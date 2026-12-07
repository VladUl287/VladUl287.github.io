# Endpoints

Endpoints are the server-side entry points for incoming WebSocket messages. Every client message is routed to an endpoint based on its key (the string passed to the [WsEndpoint("...")] attribute).
Each incoming message executes within its own Dependency Injection (DI) scope and receives an `IEndpointContext` containing everything needed to process the request: the active connection, raw message bytes, metadata headers, and helpers for sending responses or broadcasting events.

## Endpoint Types

The library provides three base classes. They all route the exact same way; the only difference is how the library handles the incoming messages and responses.

| Base Class | When to Use |
| ---- | ---- |
| `WsEndpoint` | Raw binary payloads, custom deserialization, or triggers that require no payload. |
| `WsEndpoint<TRequest>` | Fire-and-forget actions (subscriptions, commands) or endpoints with multiple conditional response types. |
| `WsEndpoint<TRequest, TResponse>` | Standard request-reply operations with a predictable return type. |

> Regardless of which base class you choose, you always have full access to `context.Response` and `context.Send` to manually send custom payloads, errors, or events to any client.

### 1. Simple Endpoint (`WsEndpoint`)

Provides raw message bytes without automatic deserialization. You control if and how the payload is parsed, and you manually send back a response, broadcast an event, or return nothing at all.

```cs
[WsEndpoint("system/status")]
public class SystemStatusEndpoint(ISystemService service) : WsEndpoint
{
    public override async Task HandleAsync(IEndpointContext context)
    {
        var message = context.Message; // Raw bytes
        var request = context.Connection.Serializer.Deserialize<StatusRequest>(message);

        if (request.Target != "Windows")
        {
            await context.Response.FailAsync("Invalid platform requested");
            return;
        }

        var result = service.GetSystemStatus(request);

        await context.Send
            .Group("status-receivers")
            .Except(context.Connection.Id) // Exclude the caller
            .SendAsync("system/status/receive", result, context.Token);
        
        await context.Response.CompleteAsync(result, context.Token);
    }
}
```

### 2. Request-only Endpoint (`WsEndpoint<TRequest>`)

Automatically deserializes the incoming payload into `TRequest` and expects no return value. Use this for fire-and-forget commands or when an endpoint needs to return different response types depending on business logic.

```cs
[WsEndpoint("notifications/subscribe")]
public class SubscribeEndpoint : WsEndpoint<SubscribeRequest>
{
    public override async Task HandleAsync(SubscribeRequest request, IEndpointContext context)
    {
        await context.Group.AddAsync(request.NotificationsRoom, context.Connection.Id);
    }
}
```

### 3. Request/Response Endpoint (`WsEndpoint<TRequest, TResponse>`)

Automatically deserializes the incoming payload into `TRequest` and serializes the returned `TResponse` back to the caller.

```cs
[WsEndpoint("chat/message/send")]
public class SendMessageEndpoint(IChatService chatService) : WsEndpoint<SendMessageRequest, MessageAck>
{
    public override async Task<MessageAck> HandleAsync(SendMessageRequest request, IEndpointContext context)
    {
        var messageId = await chatService.SaveAsync(request, context.Token);
        return new MessageAck(messageId, DateTime.UtcNow);
    }
}
```

## Endpoint Lifetime & Dependency Injection

Every incoming message executes inside a dedicated DI scope, meaning scoped services (such as Entity Framework's `DbContext`) can be safely injected into your endpoints.
By default, endpoints are resolved using their registered lifetime, or you can explicitly control how the endpoint class is instantiated by passing a `ServiceLifetime` to the `[WsEndpoint]` attribute:

```cs
[WsEndpoint("chat/message/send", ServiceLifetime.Scoped)]
public class SendMessageEndpoint(DatabaseContext dbContext) : WsEndpoint<SendMessageRequest, MessageAck>
{
    // dbContext is safely scoped to this individual message execution
}
```

|Lifetime | Behavior |
| ---- | ---- |
| `ServiceLifetime.Transient` |	A new endpoint instance is created every time a message arrives. |
| `ServiceLifetime.Scoped` | Default. One instance is created per message execution scope. |
| `ServiceLifetime.Singleton` | A single instance is shared across all connections and messages |

## Inside `IEndpointContext`

Every `HandleAsync` call receives an `IEndpointContext` instance providing access to the current connection and message pipeline:

* `context.Connection`: Active client details, connection ID, and the connection `ISerializer`.
* `context.Manager`: The global connection manager for manage active connections, groups.
* `context.Context`: The underlying ASP.NET Core `HttpContext` from the initial WebSocket handshake.
* `context.Socket`: The raw `WebSocket` instance for low-level operations.
* `context.Endpoint`: Metadata about the matched endpoint.
* `context.Message`: The raw incoming payload as bytes (`ReadOnlyMemory<byte>`/`byte[]`).
* `context.MessageHeaders`: Key-value metadata headers attached to the incoming message.
* `context.Services`: The scoped `IServiceProvider` for manually resolving dependencies.
* `context.Response`: Helpers to complete or fail the current request-reply cycle.
* `context.Send`:  Fluent helpers to send messages to the caller, specific connections, or groups.
* `context.Group`:  Helpers to add or remove connections from groups.
* `context.Token`: A `CancellationToken` that triggers if the client disconnects or the server shuts down.
