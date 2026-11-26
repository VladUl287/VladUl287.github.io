# Endpoint Types

The library supports three endpoint patterns:

## Simple Endpoint

Does not provide typed requests or responses. Users must deserialize the raw bytes themselves if needed.

```cs
[WsEndpoint("system/status")]
public class SystemStatusEndpoint : WsEndpoint
{
    public override async Task HandleAsync(IEndpointContext context)
    {
        var message = context.Message;
        var request = context.Connection.Serializer.Deserialize<Message>(message); //or use custom deserializer with custom options

        var service = context.Services.GetRequiredService<ISystemService>();
        var result = service.GetSystemStatus(request);
        
        await context.Send.SendAsync("system/status/receive", result, context.Token); 
    }
}
```

## Request-only Endpoint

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

## Request/Response Endpoint

```cs
[WsEndpoint("calculator/add")]
public class AddEndpoint : WsEndpoint<AddRequest, AddResponse>
{
    public override async Task<AddResponse> HandleAsync(AddRequest request, IEndpointContext context)
    {
        return new AddResponse
        {
            Result = request.A + request.B,
            Operation = "addition"
        };
    }
}
```

## Additional 

Client calls are not strictly tied to specific endpoint types. For example, a client can call a "Simple Endpoint" as a "Request/Response Endpoint." In this case, the framework will not parse the request message, leaving it to the user, and the client will still expect a response which can be sent manually via ```SendManager``` or ```IWsConnectionManager``` (see the [ConnectionManager](./connectionmanager.md) page for more details).
