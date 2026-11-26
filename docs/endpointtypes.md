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
        var request = context.Connection.Serializer.Deserialize<Message>(message);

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
