# Endpoint Types

The library supports three endpoint patterns:

## Simple Endpoint (No request/response)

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
        await context.Groups.AddAsync(request.NotificationId, context.Connection.Id);
        await context.Send
            .SendAsync("notifications/subscribe/receive", new Response("Success"), context.Token);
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
