# Responses & Sending Events

## Endpoint Shapes

### 1. `Result<TResponse, TError>`

For `request/response` endpoints you can express both a success type and an error type using `Result<TResponse, TError>`. When `HandleAsync` returns the error branch, the framework sends it back as an error envelope instead of a success envelope.

```cs
[WsEndpoint("calculator/add")]
public class AddEndpoint : WsEndpoint<AddRequest, Result<AddResponse, AddError>>
{
    public override async Task<Result<AddResponse, AddError>> HandleAsync(AddRequest request, IEndpointContext context)
    {
        if (((long)request.A + request.B) > int.MaxValue)
        {
            return new AddError
            {
                Error = "Integer overflow occurred."
            };
        }

        return new AddResponse
        {
            Result = request.A + request.B,
            Operation = "addition"
        };
    }
}
```

On the client, model the response as a discriminated union and narrow by property:

```ts
type AddRequest = { a: number; b: number };
type AddResponse = { result: number; operation: string } | { error: string };

const response = await client.send<AddRequest, AddResponse>("calculator/add", { a: 5, b: 10 });

if ("error" in response) {
    console.error(`Addition failed: ${response.error}`);
} else {
    console.log(`Result: ${response.result} (${response.operation})`);
}
```

The client-side discrimination mirrors the server-side union; the framework preserves the shape so `"error" in response` works as a discriminant.

### 2. `EmptyRequest / EmptyResponse`

If the client doesn't need to send or receive any data, use the predefined `WsEmptyRequest / WsEmptyResponse` types. The lib still routes the message and still assigns a CorrelationId, but no payload is deserialized or serialized.

```cs
[WsEndpoint("api/empty")]
public class EmptyEndpoint : WsEndpoint<WsEmptyRequest, WsEmptyResponse>
{
    public override Task<WsEmptyResponse> HandleAsync(WsEmptyRequest request, IEndpointContext context)
        => Task.FromResult(WsEmptyResponse.Instance);
}
```

> Why not just `WsEndpoint`? A `Simple endpoint` is also valid for an empty request, but it still hands you the raw bytes. Using the typed empty base class is clearer and avoids an accidental `Deserialize` call.

### 3. Decoupled Clients and Endpoints

Client calls are not strictly tied to a specific endpoint type. A client can call a `Simple endpoint` as if it were a `Request/Response` endpoint. In that case the framework will not parse the request message that's must be processed manually, but the client still awaits a response, which you must send manually via `SendManager` or `IWsConnectionManager` (see [Connection Manager](./connectionmanager.md#send-messages)).

```ts
type CreateItem = { name: string }
type CreateItemResponse = { id: string }

const result = await client.send<CreateItem, CreateItemResponse>(
    "api/item/create",
    { name: "first item" });

console.log(`Item created successfully with id: '${result.id}'`)
```

The three server patterns below all satisfy this client call:

**Simple enpdoint** (lib parses nothing)

```cs
public record CreateItem(string Name);
public record CreateItemResponse(Guid Id);

[WsEndpoint("api/item/create")]
public class CreateItemEndpoint : WsEndpoint
{
    public override async Task HandleAsync(IEndpointContext context)
    {
        try
        {
            var request = context.Connection.Serializer.Deserialize<CreateItem>(context.Message);

            var item = new Item { Name = request.Name };
            dbContext.Items.Add(item);
            await dbContext.SaveChangesAsync(context.Token);

            var result = new CreateItemResponse(item.Id);
            var envelope = new ResponseMessage(context.MessageHeaders.CorrelationId, result);

            await context.Send.SendAsync(envelope, context.Token);
        }
        catch (Exception)
        {
            var envelope = new ErrorMessage(
                context.MessageHeaders.CorrelationId,
                WsErrorCode.HandlerFailed,
                "Failed to create item");

            await context.Send.SendAsync(envelope, context.Token);
        }
    }
}
```

**Request only enpdpoint** (lib parses the request)

```cs
[WsEndpoint("api/item/create")]
public class CreateItemEndpoint(DatabaseContext dbContext) : WsEndpoint<CreateItem>
{
    public override async Task HandleAsync(CreateItem request, IEndpointContext context)
    {
        try
        {
            var item = new Item { Name = request.Name };
            dbContext.Items.Add(item);
            await dbContext.SaveChangesAsync(context.Token);

            var result = new CreateItemResponse(item.Id);
            var envelope = new ResponseMessage(context.MessageHeaders.CorrelationId, result);

            await context.Send.SendAsync(envelope, context.Token);
        }
        catch (Exception)
        {
            var envelope = new ErrorMessage(
                context.MessageHeaders.CorrelationId,
                WsErrorCode.HandlerFailed,
                "Failed to create item");

            await context.Send.SendAsync(envelope, context.Token);
        }
    }
}
```

**Request/Response enpdpoint** (framework parses and replies)

```cs
[WsEndpoint("api/item/create")]
public class CreateItemEndpoint : WsEndpoint<CreateItem, CreateItemResponse>
{
    public override async Task<CreateItemResponse> HandleAsync(CreateItem request, IEndpointContext context)
    {
        var item = new Item { Name = request.Name };
        dbContext.Items.Add(item);
        await dbContext.SaveChangesAsync(context.Token);

        return new CreateItemResponse(item.Id);
    }
}
```

Only the last version is idiomatic for a happy-path CRUD; the first two exist mainly to show that the lib makes no assumption about which endpoint class a client "expects." and for flexibility.

## Special cases

### 1. Send multiple response type with envelope support

`SendManager` lets you emit multiple messages during a single `HandleAsync` invocation.

```cs
[WsEndpoint("api/item/create")]
public class CreateItemEndpoint : WsEndpoint<CreateItem>
{
    public override async Task HandleAsync(CreateItem request, IEndpointContext context)
    {
        var correlationId = context.MessageHeaders.CorrelationId;

        if (string.IsNullOrWhiteSpace(request.Name))
        {
            var error = new ErrorMessage(correlationId, WsErrorCode.ValidationFail, "Name not presented");
            await context.Send.SendAsync(error, context.Token);
            return;
        }

        var item = await dbContext.Items.FirstOrDefaultAsync(c => c.Name == request.Name);
        if(item is not null) {
            await context.Send.SendAsync(
                new ResponseMessage(correlationId, new CreateItemAlreadyExists(item.Id, item.CreatedAt)),
                context.Token);
            return;
        }

        item = new Item { Name = request.Name };
        dbContext.Items.Add(item);
        await dbContext.SaveChangesAsync(context.Token);

        await context.Send.SendAsync(
            new ResponseMessage(correlationId, new CreateItemResponse(item.Id)),
            context.Token);
    }
}
```

### 2. Send response later

An endpoint can defer the response: it publishes the request to a bus and returns without replying. The response is produced later (from a handler, a background job, etc.) and sent back via the same `CorrelationId`.

```cs
[WsEndpoint("api/item/create")]
public class CreateItemEndpoint(IBus bus) : WsEndpoint<CreateItem, CreateItemResponse>
{
    public override async Task HandleAsync(CreateItem request, IEndpointContext context)
    {
        await bus.Publish(new CreateItemCommand(request, context.MessageHeaders.CorrelationId));
    }
}
```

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

> Passing `CorrelationId` through your bus is the only thing keeping the deferred reply attached to the original caller. Treat it as a message property that must survive every async hop.

### 3. Send custom error codes to the client

`ErrorMessage` carries a `WsErrorCode`. Use it for structured error handling on the client, the code is stable, the message is human-readable.

```cs
[WsEndpoint("api/item/create")]
public class SystemStatusEndpoint : WsEndpoint<CreateItem>
{
    public override async Task HandleAsync(CreateItem request, IEndpointContext context)
    {
        if(string.IsNullOrWhiteSpace(request.Name)) {
            var correlationId = context.MessageHeaders.CorrelationId;
            var response = new ErrorMessage(correlationId, WsErrorCode.ValidationFail, "Name not preseneted");
            await context.Send(response, context.Token);
            return;
        }

        var item = new Item 
        {
            Name = request.Name
        };
        await dbContext.Items.AddAsync(item);
        await dbContext.SaveChangesAsync(context.Token);

        var correlationId = context.MessageHeaders.CorrelationId;
        var result = new CreateItemResponse(item.Id);
        var response = new ResponseMessage(correlationId, result);
        await context.Send(response, context.Token);
    }
}
```

Client-side:

```cs
try {
    await client.send<CreateItem, CreateItemResponse>("api/item/create", { name: "" });
} catch (err) {
    if (err.code === "validation_fail") {
    }
}
```

## Caveat

`notify` on a **response-bearing endpoint sends nothing**. If a client calls a `Request/Response` (or `Result<…>`) endpoint using `notify` instead of `send`, there is no `CorrelationId` for the server to reply to. The lib will silently skip sending the response. It does not validate this because client and server are intentionally decoupled. If you expect a reply, always call send.

## API

### Global context

`IGlobalContext` exposes connection-level state: the active WebSocket, the connection manager, and the underlying HTTP context.

```cs
public interface IGlobalContext
{
    IWsConnection Connection { get; }
    IWsConnectionManager Manager { get; }

    HttpContext Context { get; }
    WebSocket Socket { get; }
}
```

### Endpoint context

`IEndpointContext` inherits from `IGlobalContext` and adds request-scoped state: services, the endpoint descriptor, the cancellation token, headers, the raw message bytes, and the messaging helpers.

```cs
public interface IEndpointContext : IGlobalContext
{
    IServiceProvider Services { get; }
    WsEndpointInfo Endpoint { get; }
    CancellationToken Token { get; }

    MessageHeaders MessageHeaders { get; }
    ReadOnlyMemory<byte> Message { get; }

    SendManager Send { get; }
    GroupManager Group { get; }
}
```

> Detailed docs for `SendManager`, `GroupManager`, and `IWsConnectionManager` live on the [Connection Manager](./connectionmanager.md) page.

#### `WsEndpointInfo`

```cs
public sealed class WsEndpointInfo
{
    public required string Key { get; init; }
    public required ServiceLifetime Scope { get; init; }
    public required Type Type { get; init; }
    public required EndpointMetadataCollection Metadata { get; init; }
    public required IEndpointInvoker Invoker { get; init; }
}
```

* `Key` - the endpoint string from [WsEndpoint] attribute.
* `Scope` - the DI lifetime the endpoint was registered with, from [WsEndpoint] attribute.
* `Type` - the concrete endpoint class.
* `Metadata` - the endpoint's metadata collection (attributes, etc.).
* `Invoker` - the invoker that binds the endpoint to a request.

#### `IEndpointInvoker`

The invoker is the abstraction that binds a request to a typed endpoint. You rarely touch this directly. It is surfaced here so custom dispatchers can plug in.

```cs
public interface IEndpointInvoker
{
    Task Invoke(IEndpointContext context);
}
```

#### MessageHeaders

```cs
public readonly record struct MessageHeaders(
    CorrelationId CorrelationId,
    ReadOnlyMemory<byte> Key,
    ReadOnlyMemory<byte> Value);
```

| Member |	Meaning |
| ----------- | ----------- |
| `CorrelationId` | The ID used to match a response envelope to the originating client call. If not presented with `notify` then just `default` value. |
| `Key`	| Raw bytes of the message's key. |
| `Value`	| Raw bytes of the message's value. |