# Responses & Events

The library provides multiple ways to return data, report errors, or defer replies depending on your preferred coding style and endpoint type.

## Returning Errors & Results

### 1. Throwing `WsException`

To short-circuit endpoint execution and send a structured error message and error code back to the client, throw a `WsException`.

```cs
[WsEndpoint("calculator/add")]
public class AddEndpoint : WsEndpoint<AddRequest, AddResponse>
{
    public override async Task<AddResponse> HandleAsync(AddRequest request, IEndpointContext context)
    {
        if (((long)request.A + request.B) > int.MaxValue)
        {
            throw new WsException("Integer overflow occurred.", WsErrorCode.InvalidPayload);
        }

        return new AddResponse
        {
            Result = request.A + request.B,
            Operation = "addition"
        };
    }
}
```

#### Handling Errors on the Client

When an endpoint throws a `WsException` or returns a failure result, the client promise rejects with a structured WebSocket error:

```ts
const client = useWsClient({
    url: "ws://localhost:5096/ws"
});
await client.connect();

try {
    const result = await client.send<AddRequest, AddResponse>("calculator/add", { a: 1, b: 2 });
    console.log(result.result);
} catch (error) {
    if (isWsError(error)) {
        console.log(error.message, error.code);
    } else {
        console.log(error);
    }
}
```

### 2. Returning `WsResult<TResponse>`

If you prefer a functional approach without throwing exceptions for expected validation or domain errors, wrap your return type in `WsResult<TResponse>`. Client-side error handling remains identical.

```cs
[WsEndpoint("calculator/add")]
public class AddEndpoint : WsEndpoint<AddRequest, WsResult<AddResponse>>
{
    public override async Task<WsResult<AddResponse>> HandleAsync(AddRequest request, IEndpointContext context)
    {
        if (((long)request.A + request.B) > int.MaxValue)
        {
            return WsResult.Fail("Integer overflow occurred.");
        }

        return new AddResponse(
            Result: request.A + request.B,
            Operation: "addition"
        );
    }
}
```

### 3. Manual Responses via `context.Response`

When using an untyped endpoint (`WsEndpoint` or `WsEndpoint<TRequest>`) or when you need fine-grained control over when the response is sent, use `context.Response`.

```cs
[WsEndpoint("calculator/add")]
public class AddEndpoint : WsEndpoint<AddRequest>
{
    public override async Task HandleAsync(AddRequest request, IEndpointContext context)
    {
        if (((long)request.A + request.B) > int.MaxValue)
        {
            await context.Response.FailAsync("Integer overflow occurred.");
            return;
        }

        var result = new AddResponse(
            Result: request.A + request.B,
            Operation: "addition"
        );

        await context.Response.CompleteAsync(result);
    }
}
```

### 4. Combining Approaches

You can mix `WsException`, `WsResult<TResponse>`, and `context.Response` within the same endpoint. If you send a response manually via `context.Response`, return `WsResult.None()` so the framework does not attempt to send a duplicate reply.

```cs
[WsEndpoint("calculator/add")]
public class AddEndpoint : WsEndpoint<AddRequest, WsResult<AddResponse>>
{
    public override async Task<WsResult<AddResponse>> HandleAsync(AddRequest request, IEndpointContext context)
    {
        if (request.A < 0 || request.B < 0)
        {
            throw new WsException("Negative numbers are not supported.", WsErrorCode.InvalidPayload);
        }

        if (((long)request.A + request.B) > int.MaxValue)
        {
            await context.Response.FailAsync("Integer overflow occurred.");
            return WsResult.None();
        }

        return new AddResponse(
            Result: request.A + request.B,
            Operation: "addition"
        );
    }
}
```

## Custom Error Codes

`WsException`, `WsResult.Fail`, and `context.Response.FailAsync` all accept an optional `WsErrorCode`. Use error codes for reliable, programmatic error handling on the client while keeping error messages human-readable.

```cs
await context.Response.FailAsync("NotFound.", new WsErrorCode(404));
throw new WsException("Unauthorized.", new WsErrorCode(401));
return WsResult.Fail("Too Many Requests.", new WsErrorCode(429));
```

## Deferred Responses (Outside an Endpoint)

An endpoint can defer its reply by publishing a command to a message bus or background worker and returning immediately. Once processing finishes elsewhere, you can send the response back to the original caller using their `CorrelationId`.

### 1. Publish the command with `CorrelationId`:

```cs
[WsEndpoint("api/item/create")]
public class CreateItemEndpoint(IBus bus) : WsEndpoint<CreateItem>
{
    public override async Task HandleAsync(CreateItem request, IEndpointContext context)
    {
        await bus.Publish(new CreateItemCommand(request, context.MessageHeaders.CorrelationId));
    }
}
```

### 2. Send the reply from your background handler:

```cs
public class CreateItemCommandHandler(IWsConnectionManager manager) : IHandle<CreateItemCommand>
{
    public async Task Handle(CreateItemCommand cmd, CancellationToken ct)
    {
        var item = new Item { Name = cmd.Request.Name };
        await SaveAsync(item, ct);

        var envelope = new ResponseMessage(cmd.CorrelationId, new CreateItemResponse(item.Id));
        await manager.SendAsync(cmd.CorrelationId, envelope, ct);
    }
}
```

> **Important**: Passing `CorrelationId` through your message bus is what links the deferred reply back to the awaiting client request. Ensure it is preserved across every asynchronous boundary.
