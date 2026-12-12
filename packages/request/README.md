# @hyperapp/request

Fetch effects that are safe against out-of-order responses. Only the most
recent request for a given `key` is allowed to dispatch; a response from an
older request that resolves late is discarded instead of overwriting the
newer data.

## Installation

```console
npm install @hyperapp/request
```

```js
import { request } from "@hyperapp/request"
```

## Usage

```js
const LoadUser = (state, id) => [
  { ...state, loading: true },
  request({
    key: "user",
    url: `/api/users/${id}`,
    action: GotUser,
    error: GotUserError,
  }),
]

const GotUser = (state, { response, data }) => ({
  ...state,
  loading: false,
  user: JSON.parse(data),
})
```

Repeatedly dispatching `LoadUser` is safe: if the request for user `2` is
sent before the request for user `1` resolves, the user `1` response is
ignored even if it arrives last.

The effect also returns a cleanup function, so it can be used as a
subscription; cancelling it invalidates every in-flight response bound to
the same key.

Pass a custom `fetcher` (matching the global `fetch` signature) to redirect
or mock the network call without touching the global `fetch`.

## License

[MIT](../../LICENSE.md)
