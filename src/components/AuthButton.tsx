import { useEffect, useRef, useState } from 'react'
import { LinearClient } from '../lib/linear/client'
import { LINEAR_CLIENT_ID, LINEAR_REDIRECT_URI } from '../lib/linear/config'
import { beginAuth } from '../lib/linear/oauth'
import { AUTH_CHANGED, loadLinearAuth, saveLinearAuth } from '../lib/storage/local-storage'
import { Icon } from './ui'

/** Fired on window to open the connect dialog, which lives with the header's button. */
const ASK_FOR_KEY = 'forestfire:ask-for-key'

/** Open the dialog that connects this browser to Linear: sign in with Linear where that's set up, or paste an API key. */
export function connectLinear() {
  window.dispatchEvent(new Event(ASK_FOR_KEY))
}

export function AuthButton() {
  const [connected, setConnected] = useState<boolean>(false)
  const [asking, setAsking] = useState(false)

  useEffect(() => {
    const sync = () => setConnected(!!loadLinearAuth())
    const ask = () => setAsking(true)
    sync()
    // The key is dropped elsewhere when Linear rejects it; don't keep claiming a connection.
    window.addEventListener(AUTH_CHANGED, sync)
    window.addEventListener(ASK_FOR_KEY, ask)
    return () => {
      window.removeEventListener(AUTH_CHANGED, sync)
      window.removeEventListener(ASK_FOR_KEY, ask)
    }
  }, [])

  function onSignOut() {
    if (!confirm("Disconnect from Linear? Cached data stays, but dashboards won't refresh until you connect again."))
      return
    saveLinearAuth(null)
  }

  return (
    <>
      {connected ? (
        <button className="status-btn" onClick={onSignOut} title="Disconnect from Linear">
          <span className="at-rest">Linear connected</span>
          <span className="on-hover">Disconnect</span>
        </button>
      ) : (
        <button className="btn sm" onClick={connectLinear}>
          Connect Linear
        </button>
      )}
      {asking && <ConnectDialog onClose={() => setAsking(false)} />}
    </>
  )
}

/**
 * Connects this browser to Linear. Where the build has an OAuth app, signing in with Linear comes first;
 * pasting a personal API key always works, and is checked with Linear before it is kept.
 */
function ConnectDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement | null>(null)
  const [key, setKey] = useState('')
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
  }, [])

  async function connect(e: React.FormEvent) {
    e.preventDefault()
    const token = key.trim()
    if (!token) return
    setChecking(true)
    setError(null)
    try {
      await new LinearClient({ token, kind: 'apiKey' }).gql<{ viewer: { id: string } }>('{ viewer { id } }')
      saveLinearAuth({ kind: 'apiKey', token })
      ref.current?.close()
    } catch {
      setError("Linear didn't accept that key. Check it was copied whole and hasn't been revoked.")
    } finally {
      setChecking(false)
    }
  }

  return (
    <dialog
      ref={ref}
      className="modal key-modal"
      aria-labelledby="key-title"
      onClose={onClose}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close()
      }}
    >
      <div className="modal-head">
        <div>
          <h2 id="key-title">Connect Linear</h2>
          <p>
            {LINEAR_CLIENT_ID
              ? 'Forest Fire only reads from Linear. It never changes anything.'
              : 'Paste a Linear API key of your own. It only needs read access.'}
          </p>
        </div>
        <button type="button" className="icon-btn" aria-label="Close" onClick={() => ref.current?.close()}>
          <Icon name="x" />
        </button>
      </div>
      <form className="modal-body" onSubmit={connect}>
        {LINEAR_CLIENT_ID && (
          <>
            <button
              type="button"
              className="btn key-oauth"
              onClick={() =>
                void beginAuth({ clientId: LINEAR_CLIENT_ID!, redirectUri: LINEAR_REDIRECT_URI, scope: 'read' })
              }
            >
              Sign in with Linear
            </button>
            <p className="key-or">
              <span>or use an API key</span>
            </p>
          </>
        )}
        <ol className="key-steps">
          <li>
            In Linear, open{' '}
            <a href="https://linear.app/settings/account/security" target="_blank" rel="noreferrer">
              Settings → Security &amp; access
            </a>
            .
          </li>
          <li>
            Under <b>Personal API keys</b>, create a key with <b>Read</b> access.
          </li>
          <li>Paste it below.</li>
        </ol>
        <label className="field">
          <span className="field-label">API key</span>
          <input
            className="input mono"
            type="password"
            autoComplete="off"
            placeholder="lin_api_…"
            value={key}
            onChange={(e) => {
              setKey(e.target.value)
              setError(null)
            }}
            aria-invalid={!!error}
            autoFocus={!LINEAR_CLIENT_ID}
          />
        </label>
        {error && (
          <p className="key-error" role="alert">
            {error}
          </p>
        )}
        <p className="key-note">
          Either way, the connection stays in this browser and is sent only to Linear. Disconnect to remove it.
        </p>
        <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn secondary sm" onClick={() => ref.current?.close()}>
            Cancel
          </button>
          <button
            type="submit"
            className={LINEAR_CLIENT_ID ? 'btn secondary sm' : 'btn sm'}
            disabled={checking || !key.trim()}
          >
            {checking ? 'Checking…' : 'Connect'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
