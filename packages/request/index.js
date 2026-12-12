// One entry per in-flight request key holds its monotonically increasing
// token. Only the effect holding the latest token is allowed to dispatch, so
// a response that arrives late can never overwrite a newer request's result.
const tokens = new Map()

const requestEffect = (
  dispatch,
  { key = "default", url, options, action, error, fetcher = fetch }
) => {
  const token = (tokens.get(key) || 0) + 1
  tokens.set(key, token)

  fetcher(url, options)
    .then((response) => response.text().then((data) => ({ response, data })))
    .then((result) => {
      if (tokens.get(key) === token) {
        dispatch(action, result)
        tokens.delete(key)
      }
    })
    .catch((err) => {
      if (tokens.get(key) === token && error) {
        dispatch(error, err)
      }
      if (tokens.get(key) === token) tokens.delete(key)
    })

  // Cancelling the subscription (for example, leaving the page) invalidates
  // every in-flight response bound to this key.
  return () => {
    if (tokens.get(key) === token) tokens.delete(key)
  }
}

/**
 * @example
 * const LoadUser = (state, id) => [
 *   { ...state, loading: true },
 *   request({
 *     key: "user",
 *     url: `/api/users/${id}`,
 *     action: GotUser,
 *     error: GotUserError,
 *   }),
 * ]
 */
export const request = (props) => [requestEffect, props]
