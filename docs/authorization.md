# Authorization

Authentication and authorization work similarly to `SignalR` and standard `ASP.NET Core` endpoints. Because browsers cannot set custom `Authorization` headers during a WebSocket handshake, bearer tokens must be passed via the query string and extracted on the server.

## Client configuration

### JWT token authentication

When using JWT or token-based authentication, pass the access token in the `access_token` query string parameter when building the connection URL:

```ts
const wsUrl = `${WS_BASE_URL}?access_token=${encodeURIComponent(auth.token.value)}`
const client = useWsClient({ url: wsUrl })
await client.connect()
```

If your access token expires and gets refreshed (for example, during automatic reconnects), pass a factory function instead of a static string to `url` so the client always resolves the latest token before connecting:

```ts
const client = useWsClient({
  url: () => `${WS_BASE_URL}?access_token=${encodeURIComponent(auth.token.value)}`
})
await client.connect()
```

### Cookie authentication

If your application uses cookie-based authentication, you do not need to append anything to the URL. The browser automatically includes cookies in the initial HTTP upgrade request, and ASP.NET Core populates `HttpContext.User` as usual.

```cs
const client = useWsClient({ url: WS_BASE_URL })
await client.connect()
```

### Server configuration (JWT)

In ASP.NET Core, configure `JwtBearerEvents.OnMessageReceived` to read the token from the `access_token` query parameter when the request path matches your WebSocket endpoint:

```cs
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtOptions.SecretKey)),
            ValidateIssuer = false,
            ValidateAudience = false,
            RoleClaimType = ClaimTypes.Role
        };
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var accessToken = context.Request.Query["access_token"];

                var path = context.HttpContext.Request.Path;
                if (!string.IsNullOrEmpty(accessToken) && path.Equals("/ws"))
                    context.Token = accessToken;

                return Task.CompletedTask;
            }
        };
    });
```

> **Security note**: Query strings are often logged by web servers, proxies, and load balancers. Always use `wss://` (TLS) in production and keep access token lifetimes short.

## Applying authorization

Authorization can be applied at three levels: globally (per connection), per endpoint, or both combined.

## Per connection

Global authorization is applied to every endpoint mapped under the same base path. Use it for connection-wide concerns such as the authentication scheme.

```cs
app.MapEndpoints(
    "/ws",
    (opt) =>
    {
        opt.AuthorizationData =
        [
            new AuthorizeAttribute
            {
                AuthenticationSchemes = JwtBearerDefaults.AuthenticationScheme
            }
        ];
    });
```

## Per endpoint

Per-endpoint authorization applies only to the decorated endpoint. Use it for fine-grained policies specific to a single endpoint.

```cs
builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("ws.chat.access", policy => policy.RequireClaim("scope", "ws.chat"));
});

[Authorize(Policy = "ws.chat.access")]
[WsEndpoint("chat/message/send")]
public class ChatEndpoint : WsEndpoint<ChatMessage>
{
    // ...
}
```

## Combined

Global and endpoint-level authorization are additive a connection must satisfy both to reach the endpoint. 
Use global rules for connection-wide concerns (e.g. authentication scheme) and per-endpoint attributes for fine-grained policies.