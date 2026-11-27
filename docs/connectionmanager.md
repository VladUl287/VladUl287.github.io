# Connection Manager

```IWsConnectionManager``` is the central registry for active connections and group memberships, and the entry point for sending messages. It is registered in the DI container as **singleton**, so it can be injected into any endpoint or service.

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

## SendManager

Helper for fluent building send destination. Can send `WsMessage` itself or just accept data which will be treaded as `EventMessage`

```cs
public sealed class SendManager
{
    public SendManager Client(string connectionId);
    public SendManager Group(string groupName);
    public SendManager All();

    public ValueTask SendAsync(WsMessage envelope, CancellationToken token = default);
    public ValueTask SendAsync<TData>(string key, TData data, CancellationToken token = default)
        where TData : notnull;
}
```

| Property | Description |
| ----------- | ----------- |
| `Client(connectionId)` | Add connection to destination |
| `Group(groupName)` | Add group to destination |
| `All()` | Add all connections to destination |
| `SendAsync(envelope, token)` | Send envelope to selected connections and groups |
| `SendAsync(key, data, token)` | Send data to specific client key using `EventMessage` |

## GroupManager

```cs
public readonly struct GroupManager(IWsConnectionManager manager)
{
    public readonly ValueTask<bool> AddAsync(string group, string connectionId, CancellationToken token = default);
    public readonly ValueTask<bool> RemoveAsync(string group, string connectionId, CancellationToken token = default);
}
```

| Property | Description |
| ----------- | ----------- |
| `AddAsync(group, connectionId, token)` | Add connection to group |
| `RemoveAsync(group, connectionId, token)` | Remove connection from group |

## Usage example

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
```