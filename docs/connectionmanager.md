# Connection Manager

```IWsConnectionManager``` is the central registry for active connections and group memberships, and the entry point for sending messages. It is registered in the DI container as **singleton**, so it can be injected into any endpoint or service.

### Interface

```cs
public interface IWsConnectionManager
{
    ValueTask<bool> TryAdd(IWsConnection connection, CancellationToken token);
    ValueTask<bool> TryRemove(string connectionId, CancellationToken token);

    ValueTask<bool> AddToGroup(string group, string connectionId, CancellationToken token);
    ValueTask<bool> RemoveFromGroup(string group, string connectionId, CancellationToken token);

    ValueTask Send(WsMessage envelope, CancellationToken token);
    ValueTask Send(string connectionId, WsMessage envelope, CancellationToken token);
    ValueTask Send(IEnumerable<string> connections, WsMessage envelope, CancellationToken token);

    ValueTask SendToGroup(string group, WsMessage envelope, CancellationToken token);
    ValueTask SendToGroup(IEnumerable<string> groups, WsMessage envelope, CancellationToken token);
}
```

## Connections

```TryAdd / TryRemove```

Manage the registry of active connections. Both return true on success and false if the operation could not be performed.

```cs
ValueTask<bool> TryAdd(IWsConnection connection, CancellationToken token);
ValueTask<bool> TryRemove(string connectionId, CancellationToken token);
```

Connection registration is handled automatically by the host. Call these directly only when you manage connection lifecycles yourself.

## Groups

Groups let you address a set of connections by name without tracking individual connections.

```AddToGroup / RemoveFromGroup```

```cs
ValueTask<bool> AddToGroup(string group, string connectionId, CancellationToken token);
ValueTask<bool> RemoveFromGroup(string group, string connectionId, CancellationToken token);
```

Add or remove a connection from a named group. Both return true on success and false if the connection or group could not be performed.

```cs
app.MapEndpoints(
    "/ws",
    (opt) =>
    {
        opt.OnConnected = async (context) =>
        {
            var userId = context.Context.User
                .GetUserId<int>()
                .ToString();
            await context.Manager.AddToGroup(userId, context.Connection.Id, default);
        };
        opt.OnDisconnected = async (context) =>
        {
            var userId = context.Context.User
                .GetUserId<int>()
                .ToString();
            await context.Manager.RemoveFromGroup(userId, context.Connection.Id, default);
        };
    })
```

## Send messages

All ```Send``` overloads take a ```WsMessage``` envelope and a ```CancellationToken```. They differ only in their target.

| Method | Recipients |
| ----------- | ----------- |
| ```Send(envelope, token)``` | All active connections (broadcast) |
| ```Send(connectionId, envelope, token)``` | A single connection |
| ```Send(connections, envelope, token)``` | A set of connections |
| ```SendToGroup(group, envelope, token)``` | All connections in one group |
| ```SendToGroup(groups, envelope, token)``` | All connections in all of the given groups |

## Wire Messages

Every frame exchanged over the socket is a ```WsMessage```. The base type is abstract and discriminates between three concrete kinds via a ```MessageType``` tag.

```cs
public readonly record struct MessageType(byte Value)
{
    public static readonly MessageType Response = new(1);
    public static readonly MessageType Error = new(2);
    public static readonly MessageType Event = new(3);
}

public abstract record WsMessage
{
    public abstract MessageType Type { get; }
}

public sealed record ResponseMessage(uint CorrelationId, object Value) : WsMessage
{
    public override MessageType Type => MessageType.Response;
}

public sealed record ErrorMessage(uint CorrelationId, WsErrorCode Code, string Message) : WsMessage
{
    public override MessageType Type => MessageType.Error;
}

public sealed record EventMessage(string Key, object Value) : WsMessage
{
    public override MessageType Type => MessageType.Event;
}
```

## Usage example

1. **Untiedness of client and endpoints**

Client calls are not strictly tied to specific endpoint types. For example, a client can call a "Simple Endpoint" as a "Request/Response Endpoint." In this case, the framework will not parse the request message, leaving it to the user, and the client will still expect a response which can be sent manually.

```ts
type CreateItem = { name: string }
type CreateItemResponse = { id: string }

const result = await client.send<CreateItem, CreateItemResponse>("api/item/create", { name: "first item" })
console.log(`Item created successfully with id: '${result.id}'`)
```

on server we can use three enpdoint patterns to handle that

**Simple enpdoint**

```cs
public record CreateItem(string Name);
public record CreateItemResponse(Guid Id);

[WsEndpoint("api/item/create")]
public class SystemStatusEndpoint : WsEndpoint
{
    public override async Task HandleAsync(IEndpointContext context)
    {
        try {
            var message = context.Message;
            var request = context.Connection.Serializer.Deserialize<CreateItem>(message);

            var item = new Item 
            {
                Name = request.Name
            };
            await dbContext.Items.AddAsync(item);
            await dbContext.SaveChangesAsync(context.Token);

            var correlationId = context.MessageHeaders.CorrelationId;
            var result = new CreateItemResponse(item.Id);
            var envelope = new ResponseMessage(correlationId, result);

            await context.Send.SendAsync(envelope, context.Token); 
        } catch(Exception ex) {
            var correlationId = context.MessageHeaders.CorrelationId;
            var envelope = new ErrorMessage(correlationId, WsErrorCode.HandlerFailed, "Fail to create item");
            await context.Send.SendAsync(envelope, context.Token); 
        }
    }
}
```

**Request only enpdpoint**

```cs
[WsEndpoint("api/item/create")]
public class SystemStatusEndpoint : WsEndpoint<CreateItem>
{
    public override async Task HandleAsync(CreateItem request, IEndpointContext context)
    {
        try {
            var item = new Item 
            {
                Name = request.Name
            };
            await dbContext.Items.AddAsync(item);
            await dbContext.SaveChangesAsync(context.Token);

            var correlationId = context.MessageHeaders.CorrelationId;
            var result = new CreateItemResponse(item.Id);
            var envelope = new ResponseMessage(correlationId, result);

            await context.Send.SendAsync(envelope, context.Token); 
        } catch(Exception ex) {
            var correlationId = context.MessageHeaders.CorrelationId;
            var envelope = new ErrorMessage(correlationId, WsErrorCode.HandlerFailed, "Fail to create item");
            await context.Send.SendAsync(envelope, context.Token); 
        }
    }
}
```

**Request/Response enpdpoint**

```cs
[WsEndpoint("api/item/create")]
public class SystemStatusEndpoint : WsEndpoint<CreateItem, CreateItemResponse>
{
    public override async Task HandleAsync(CreateItem request, IEndpointContext context)
    {
        var item = new Item 
        {
            Name = request.Name
        };
        await dbContext.Items.AddAsync(item);
        await dbContext.SaveChangesAsync(context.Token);

        var correlationId = context.MessageHeaders.CorrelationId;
        var result = new CreateItemResponse(item.Id);
        return result;
    }
}
```

<!-- 
Inject the manager into a service to push messages to connections outside of an active ```HandleAsync``` call:

```cs
public class NotificationService
{
    private readonly IWsConnectionManager _connectionManager;

    public NotificationService(IWsConnectionManager connectionManager)
    {
        _connectionManager = connectionManager;
    }

    public async Task NotifyRoomAsync(int roomId, string message, CancellationToken token)
    {
        var envelope = new EventMessage("user/notify", message);
        
        await _connectionManager.SendToGroup($"room:{roomId}", envelope, token);
    }
}
``` -->