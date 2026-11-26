# Endpoints

Endpoints are the server-side entry points for WebSocket messages. Every incoming client message is routed to an endpoint by its key (the string passed to `[WsEndpoint("...")]`), which is then invoked within its own DI scope and given access to the connection, message bytes, headers, and helpers for sending responses.

## Endpoint Types

The library provides three base classes. They all route the same way. The only difference is whether the library automatically parses the request or sends a response.

| Base Class |	Parses Request | Sends Response | When to Use |
| ---- | ---- |	---- |	---- |
| `WsEndpoint` | No (raw bytes) | No | Custom serialization or raw binary payloads. |
| `WsEndpoint<TRequest>` | Yes | No | Fire-and-forget actions (subscriptions, notifications, commands). |
| `WsEndpoint<TRequest, TResponse>` | Yes |	Yes | Standard request-reply calls where the client awaits a result. |

### 1. Simple Endpoint (`WsEndpoint`)

Gives you the raw message bytes without parsing. You deserialize the payload and send any responses manually.

```cs
[WsEndpoint("system/status")]
public class SystemStatusEndpoint : WsEndpoint
{
    public override async Task HandleAsync(IEndpointContext context)
    {
        var message = context.Message;
        var request = context.Connection.Serializer.Deserialize<StatusRequest>(message);

        var service = context.Services.GetRequiredService<ISystemService>();
        var result  = service.GetSystemStatus(request);

        await context.Send.SendAsync("system/status/receive", result, context.Token);
    }
}
```

### 2. Request-only Endpoint (`WsEndpoint<TRequest>`)

Automatically deserializes the incoming message into `TRequest` and returns nothing. Use this when the client doesn't expect a direct reply.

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

> Note: Need to send a message anyway? You can still use `context.Send` inside a request-only endpoint (see [Special Routing & Responses](./specialrouting)).

### 3. Request/Response Endpoint (`WsEndpoint<TRequest, TResponse>`)

Automatically deserializes `TRequest` and sends the returned `TResponse` back to the caller.

```cs
[WsEndpoint("chat/message/send")]
public class SendMessageEndpoint : WsEndpoint<SendMessageRequest, MessageAck>
{
    public override async Task<MessageAck> HandleAsync(SendMessageRequest request, IEndpointContext context)
    {
        var chatService = context.Services.GetRequiredService<IChatService>();
        var messageId = await chatService.SaveAsync(request, context.Token);

        return new MessageAck(messageId, DateTime.UtcNow);
    }
}
```

## Endpoint Lifetime

Each incoming message executes inside its own Dependency Injection (DI) scope. You can control how your endpoint class itself is instantiated by passing a `ServiceLifetime` to the `[WsEndpoint]` attribute:

```cs
[WsEndpoint("chat/message/send", ServiceLifetime.Scoped)]
public class SendMessageEndpoint : WsEndpoint<SendMessageRequest, MessageAck>
{
    // ...
}
```

• `Scoped` (Default): One endpoint instance is created per message DI scope. Useful if your endpoint shares state with scoped services (like an EF Core DbContext) during a single request.
• `Transient`: A new endpoint instance is created every time a message arrives. Best for lightweight, stateless handlers.
• `Singleton`: A single endpoint instance is reused across the entire lifetime of the server. Avoid storing per-user or per-message state in class fields, and resolve scoped services via `context.Services`.

## Inside `IEndpointContext`

Every `HandleAsync` call receives an `IEndpointContext` with everything needed to process the message:

* `context.Connection`: Client details, connection ID, and the active Serializer.
* `context.Message`: The raw incoming payload bytes.
* `context.MessageHeaders`: Metadata headers sent with the message.
* `context.Services`: The scoped `IServiceProvider` for resolving dependencies.
* `context.Send`: Helpers to reply to the caller or message other clients.
* `context.Group`: Helpers to add or remove connections from groups.
* `context.Token`: A `CancellationToken` triggered if the client disconnects.
