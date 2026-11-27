# Configuration

You can configure library when register it in DI services with `AddWsEndpoints` for global usage or using `MapEndpoints`. When you configure both methods `MapEnpdoints` ovveride options setted in `AddWsEndpoints`, this maked for cases when you wanna use multiple routes `MapEndpoints` with different options, like route or authorization data or socket options and etc.

## Configure Services Example

```cs
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddWsEndpoints();

var app = builder.Build();
app.MapEndpoints("/ws", (opt) =>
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
```

## Configure Multiple Socket Routes

When you wanna configure multiple socket routes you can set them up differently but also you can use `AddWsEndpoints` as base for both of them configuration.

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

Both `admin` and `user` routes have same `WebSocketOptions` for their connections. But also each of them can reconfgiure it for itself as needed.

## Options structure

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

Manage authroization information to only authorized user can establish websocket connection.

```cs
builder.Services.AddWsEndpoints((opt) =>
{
    opt.AuthorizationData = [
        new AuthorizeAttribute { Roles = "Admin" }
    ];
});
```

### `WebSocketOptions`

Configuration options for the WebSocketMiddleware.

### `MaxDegreeOfParallelism`

Configuration for `Parallel` class which iterate over incoming messages, so it is configuring how many parallel messages will be processed at time.

### `TaskScheduler`

Cofngiuration for `Parallel` class which uses special TaskScheduler for schedule tasks

### `DefaultBufferSize`

Buffer for receive bytes from websocket, default is 4Kb, reconfigure if messages is bigger than that to not do many iterations

### `MaxBufferSize`

If message is more than this size in bytes then you get `OutOfMemoryException` and will be disconnected

### `ShrinkBuffer`

Flag wether it is shrink message buffer to `DefaultBufferSize` after process it, default is true, disable it if there many messages over DefaultBufferSize to not extend buffer each time

### `OnConnected`

Hook which will be called after user successfully connected

### `OnDisconnected`

Hook which will be called after user disconnected
