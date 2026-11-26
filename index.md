---
layout: home

hero:
  name: "WebSockets.Otp"
  tagline: "A REPR-style alternative to SignalR and raw WebSockets"
  actions:
    - theme: brand
      text: Get Started
      link: /docs/quickstart
    - theme: alt
      text: View on GitHub
      link: https://github.com/VladUl287/WebSockets.Otp
---

```cs
public sealed record AddRequest(int A, int B);
public sealed record AddResponse(int Result);
```

```cs
[WsEndpoint("calculator/add")]
public class AddEndpoint : WsEndpoint<AddRequest, AddResponse>
{
    public override Task<AddResponse> HandleAsync(AddRequest request, IEndpointContext context)
    {
        var response = new AddResponse { Result = request.A + request.B };
        return Task.FromResult(response);
    }
}
```

```ts
const client = useWsClient({ url: "ws://localhost:5096/ws" });
await client.connect();

type AddRequest = { a: number, b: number }
type AddResponse = { result: number }

const result = await socket.send<AddRequest, AddResponse>("calculator/add", { a: 1, b: 2 });
console.log(result.result);
```