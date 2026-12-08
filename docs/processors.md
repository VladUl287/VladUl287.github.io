# Pre/Post processors

Processors are `singleton` services that execute before or after an endpoint runs. You can attach them to an endpoint using the `[WsProcessor<TProcessor>]` attribute. Processors execute sequentially in the order they are registered on the endpoint.

```cs
public sealed class LogRequestProcessor<TRequest>(ILogger<LogRequestProcessor<TRequest>> logger) 
    : IWsPreProcessor<TRequest>
{
    public Task PreProcessAsync(TRequest request, IEndpointContext context)
    {
        var json = JsonSerializer.Serialize(request);
        logger.LogInformation("Incoming request: {Payload}", json);
        return Task.CompletedTask;
    }
}

[WsProcessor<LogRequestProcessor<ChatMessage>>]
public sealed class ChatSendEndpoint : WsEndpoint<ChatMessage> 
{
    // Endpoint implementation...
}
```

## Pre processors

Pre-processors execute before the `WsEndpoint` handler is invoked.

#### Available Interfaces

There are two pre-processor interfaces depending on whether your endpoint accepts a typed request:

```cs
public interface IWsPreProcessor : IWsProcessor
{
    Task PreProcessAsync(IEndpointContext context);
}

public interface IWsPreProcessor<in TRequest> : IWsProcessor
{
    Task PreProcessAsync(TRequest request, IEndpointContext context);
}
```

> **Compatibility Note**: You cannot apply a typed `IWsPreProcessor<TRequest>` to an endpoint that does not define a request model. However, you can apply a non-generic `IWsPreProcessor` to any endpoint, regardless of its request or response types.

#### Short-Circuiting Execution

You can halt pipeline execution early by completing the response directly via `context.Response`. If a pre-processor completes the response, all subsequent pre-processors and the endpoint itself are skipped.

```cs
public sealed class CachePreProcessor(ICacheService cacheService) : IWsPreProcessor
{
    public async Task PreProcessAsync(IEndpointContext context)
    {
        var messageHash = XxHash64.HashToUInt64(context.Message.Span);

        if (cacheService.TryGet(messageHash, out var cachedResponse))
        {
            // Short-circuits the pipeline; remaining processors and the endpoint will not run
            await context.Response.CompleteAsync(cachedResponse);
        }
    }
}

public sealed class LogRequestPreProcessor<TRequest>(ILogger<LogRequestPreProcessor<TRequest>> logger) 
    : IWsPreProcessor<TRequest>
{
    public Task PreProcessAsync(TRequest request, IEndpointContext context)
    {
        logger.LogInformation("Processing request: {Request}", JsonSerializer.Serialize(request));
        return Task.CompletedTask;
    }
}

[WsProcessor<CachePreProcessor>]
[WsProcessor<LogRequestPreProcessor<Guid>>]
public sealed class GetMessageEndpoint(DatabaseContext dbContext) : WsEndpoint<Guid, Message>
{
    public override Task<Message> HandleAsync(Guid messageId, IEndpointContext context)
    {
        return dbContext.Messages.FirstAsync(m => m.Id == messageId);
    }
}
```

## Post processors

Post-processors execute after the WsEndpoint handler finishes.

#### Available Interfaces

There are three post-processor interfaces to match your endpoint signature:

```cs
public interface IWsPostProcessor : IWsProcessor
{
    Task PostProcessAsync(IEndpointContext context);
}

public interface IWsPostProcessor<in TRequest> : IWsProcessor
{
    Task PostProcessAsync(TRequest request, IEndpointContext context);
}

public interface IWsPostProcessor<in TRequest, in TResponse> : IWsProcessor
{
    Task PostProcessAsync(TRequest request, TResponse response, IEndpointContext context);
}
```

#### Compatibility Matrix

| Endpoint | `IWsPostProcessor` | `IWsPostProcessor<TReq>` | `IWsPostProcessor<TReq, TRes>` |
| --- | --- | --- | --- |
| `WsEndpoint` | ✅ | ❌ | ❌ |
| `WsEndpoint<TReq>` | ✅ | ✅ | ❌ |
| `WsEndpoint<TReq, TRes>` | ✅ | ✅ | ✅ |

## Response Timing Behavior

* **Automatic Response**: When using `WsEndpoint<TRequest, TResponse>`, the library waits until all post-processors finish executing before sending the response to the client. This allows post-processors to inspect or mutate the response object safely.
* **Manual Response**: If you manually send a response inside your endpoint via `context.Response`, the response is transmitted immediately, and all post-processors will still execute afterward.

#### Example

```cs
public sealed class ConnectionAuditPostProcessor(ILogger<ConnectionAuditPostProcessor> logger) 
    : IWsPostProcessor
{
    public Task PostProcessAsync(IEndpointContext context)
    {
        logger.LogDebug(
            "Endpoint {EndpointKey} executed on connection {ConnectionId}", 
            context.Endpoint.Key, 
            context.Connection.Id);
            
        return Task.CompletedTask;
    }
}

public sealed class MessageAuditPostProcessor(ILogger<MessageAuditPostProcessor> logger) 
    : IWsPostProcessor<Guid>
{
    public Task PostProcessAsync(Guid messageId, IEndpointContext context)
    {
        logger.LogInformation("Message {MessageId} was queried", messageId);
        return Task.CompletedTask;
    }
}

public sealed class EnrichMessagePostProcessor : IWsPostProcessor<GetMessageRequest, Message>
{
    public Task PostProcessAsync(GetMessageRequest request, Message response, IEndpointContext context)
    {
        // Mutates the response before the library sends it to the client
        response.IsLatest = request.Version == 1;
        return Task.CompletedTask;
    }
}

[WsProcessor<ConnectionAuditPostProcessor>]
[WsProcessor<MessageAuditPostProcessor>]
[WsProcessor<EnrichMessagePostProcessor>]
public sealed class GetMessageEndpoint(DatabaseContext dbContext) 
    : WsEndpoint<GetMessageRequest, Message>
{
    public override Task<Message> HandleAsync(GetMessageRequest request, IEndpointContext context)
    {
        return dbContext.Messages.FirstAsync(m => m.Id == request.MessageId);
    }
}
```
 