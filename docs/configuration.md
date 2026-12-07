# Configuration

You can configure the library globally when registering it in your DI container using `AddWsEndpoints`, or per route using `MapEndpoints`. When configured in both places, options set in `MapEndpoints` override the global defaults from `AddWsEndpoints`. This is useful when exposing multiple WebSocket routes that require different settings, such as custom authorization policies or socket options.

## Configure Services Example

```cs
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddWsEndpoints();

var app = builder.Build();
app.MapEndpoints("/ws", opt =>
{
    opt.OnConnected = async context =>
    {
        await context.Manager.AddToGroup("general-chat", context.Connection.Id, default);
    };
    opt.OnDisconnected = async context =>
    {
        await context.Manager.RemoveFromGroup("general-chat", context.Connection.Id, default);
    };
});
```

## Configure Multiple Socket Routes

When mapping multiple WebSocket endpoints, you can define shared baseline settings in `AddWsEndpoints` and override or extend them for specific routes in `MapEndpoints`.

```cs
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddWsEndpoints((opt) =>
{
    opt.WebSocketOptions = new WebSocketOptions()
    {
        KeepAliveInterval = TimeSpan.FromSeconds(10)
    };
});

var app = builder.Build();

app.MapEndpoints("/ws/user", (opt) =>
{
    opt.OnConnected = async (context) =>
    {
        await context.Manager.AddToGroup("general-chat", context.Connection.Id, default);
    };
    opt.OnDisconnected = async (context) =>
    {
        await context.Manager.RemoveFromGroup("general-chat", context.Connection.Id, default);
    };
});

app.MapEndpoints("/ws/admin", (opt) =>
{
    opt.AuthorizationData = [new AuthorizeAttribute { Roles = "Admin" }];
});
```

In this example, both `/ws/user` and `/ws/admin` inherit the `KeepAliveInterval` configured in `AddWsEndpoints`, while each route defines its own connection hooks or authorization requirements. Any route can also override WebSocketOptions if needed.

## Options Reference

```cs
public sealed class WsConfig
{
    public IList<IAuthorizeData> AuthorizationData { get; set; } = [];
    public WebSocketOptions WebSocketOptions { get; set; } = new();
    public int MaxDegreeOfParallelism { get; set; } = Environment.ProcessorCount * 10;
    public TaskScheduler? TaskScheduler { get; set; }
    public int DefaultBufferSize { get; set; } = 4 * 1024; // 4KB
    public int MaxBufferSize { get; set; } = 4 * 1024 * 1024; // 4MB
    public bool ShrinkBuffer { get; set; } = true;
    public Func<IGlobalContext, Task>? OnConnected { get; set; }
    public Func<IGlobalContext, Task>? OnDisconnected { get; set; }
}
```

### `AuthorizationData`

Defines authorization requirements so that only authorized users can establish a WebSocket connection.

```cs
builder.Services.AddWsEndpoints((opt) =>
{
    opt.AuthorizationData = [
        new AuthorizeAttribute { Roles = "Admin" }
    ];
});
```

### `WebSocketOptions`

Standard `WebSocketOptions` passed to the underlying `WebSocketMiddleware`.

### `MaxDegreeOfParallelism`

Sets the maximum number of incoming messages processed concurrently per connection using `Parallel`. Defaults to `Environment.ProcessorCount * 10`.

### `TaskScheduler`

Specifies a custom `TaskScheduler` used to schedule parallel message processing tasks.

### `DefaultBufferSize`

The initial buffer size (in bytes) allocated for receiving WebSocket frames. Defaults to `4096` (4 KB). Increase this value if your typical messages are larger to reduce buffer resize iterations.

### `MaxBufferSize`

The maximum allowed message size (in bytes). Defaults to `4194304` (4 MB). If an incoming message exceeds this limit, an `OutOfMemoryException` is thrown and the client is disconnected.

### `ShrinkBuffer`

Determines whether the receive buffer shrinks back to `DefaultBufferSize` after processing a large message. Defaults to `true`. Disable this if your application frequently receives messages larger than DefaultBufferSize to avoid repeated buffer allocations.

### `OnConnected`

An asynchronous callback invoked immediately after a client successfully connects.

### `OnDisconnected`

An asynchronous callback invoked after a client disconnects.
