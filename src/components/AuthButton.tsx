import { useEffect, useState } from 'react'
import { LinearClient } from '../lib/linear/client'
import { LINEAR_CLIENT_ID, LINEAR_REDIRECT_URI } from '../lib/linear/config'
import { beginAuth } from '../lib/linear/oauth'
import { AUTH_CHANGED, loadLinearAuth, saveLinearAuth } from '../lib/storage/local-storage'
import { Button, Field, Input, Modal } from './ui'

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
        <button
          type="button"
          className="group inline-flex h-8 items-center gap-2 rounded-full border border-border bg-surface px-3 text-sm font-semibold text-soft transition-colors duration-150 before:size-2 before:rounded-full before:bg-green-fill before:shadow-[0_0_0_3px_var(--color-green-bg)] hover:border-border-strong hover:bg-surface-2 max-[480px]:gap-1.5 max-[480px]:px-2 max-[480px]:text-xs max-[480px]:whitespace-nowrap"
          onClick={onSignOut}
          title="Disconnect from Linear"
        >
          {/* On a phone the top bar has no room for the longer wording. */}
          <span className="group-hover:hidden group-focus-visible:hidden">
            <span className="max-[480px]:hidden">Linear connected</span>
            <span className="min-[481px]:hidden">Connected</span>
          </span>
          <span className="hidden group-hover:inline group-focus-visible:inline">Disconnect</span>
        </button>
      ) : (
        <Button size="sm" className="max-[480px]:px-2.5 max-[480px]:text-xs" onClick={connectLinear}>
          <span>
            Connect<span className="max-[480px]:hidden"> Linear</span>
          </span>
        </Button>
      )}
      <Modal
        open={asking}
        onOpenChange={setAsking}
        size="sm"
        title="Connect Linear"
        description={
          LINEAR_CLIENT_ID
            ? 'Forest Fire only reads from Linear. It never changes anything.'
            : 'Paste a Linear API key of your own. It only needs read access.'
        }
      >
        <ConnectForm onClose={() => setAsking(false)} />
      </Modal>
    </>
  )
}

/**
 * Connects this browser to Linear. Where the build has an OAuth app, signing in with Linear comes first;
 * pasting a personal API key always works, and is checked with Linear before it is kept.
 * It lives inside the dialog, so it starts afresh each time the dialog opens.
 */
function ConnectForm({ onClose }: { onClose: () => void }) {
  const [key, setKey] = useState('')
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function connect(e: React.FormEvent) {
    e.preventDefault()
    const token = key.trim()
    if (!token) return
    setChecking(true)
    setError(null)
    try {
      await new LinearClient({ token, kind: 'apiKey' }).gql<{ viewer: { id: string } }>('{ viewer { id } }')
      saveLinearAuth({ kind: 'apiKey', token })
      onClose()
    } catch {
      setError("Linear didn't accept that key. Check it was copied whole and hasn't been revoked.")
    } finally {
      setChecking(false)
    }
  }

  return (
    <form onSubmit={connect}>
      {LINEAR_CLIENT_ID && (
        <>
          <Button
            className="w-full"
            onClick={() =>
              void beginAuth({ clientId: LINEAR_CLIENT_ID!, redirectUri: LINEAR_REDIRECT_URI, scope: 'read' })
            }
          >
            Sign in with Linear
          </Button>
          <p className="my-4 flex items-center gap-3 text-xs text-muted before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
            <span>or use an API key</span>
          </p>
        </>
      )}
      <ol className="mb-4 list-decimal pl-5 leading-[1.7] text-soft">
        <li>
          In Linear, open{' '}
          <a href="https://linear.app/settings/account/security" target="_blank" rel="noreferrer" className="link">
            Settings → Security &amp; access
          </a>
          .
        </li>
        <li>
          Under <b>Personal API keys</b>, create a key with <b>Read</b> access.
        </li>
        <li>Paste it below.</li>
      </ol>
      <Field label="API key" className="mb-3">
        <Input
          mono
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
      </Field>
      {error && (
        <p className="mb-3 text-red" role="alert">
          {error}
        </p>
      )}
      <p className="mb-4 text-xs text-muted">
        Either way, the connection stays in this browser and is sent only to Linear. Disconnect to remove it.
      </p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant={LINEAR_CLIENT_ID ? 'secondary' : 'primary'}
          size="sm"
          disabled={checking || !key.trim()}
        >
          {checking ? 'Checking…' : 'Connect'}
        </Button>
      </div>
    </form>
  )
}
