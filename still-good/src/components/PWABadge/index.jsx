import './index.css'

import { useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

function PWABadge({ onCheckComplete, onDismiss }) {
  const checkCompleted = useRef(false)
  const [updateAvailable, setUpdateAvailable] = useState(false)

  function completeCheck(hasUpdate) {
    if (checkCompleted.current) return
    checkCompleted.current = true

    if (hasUpdate) setUpdateAvailable(true)
    onCheckComplete?.(hasUpdate)
  }

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onNeedRefresh() {
      completeCheck(true)
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) {
        completeCheck(false)
        return
      }

      registration.update()
        .then(() => completeCheck(Boolean(registration.waiting)))
        .catch((error) => {
          console.error('Não foi possível verificar atualizações do aplicativo.', error)
          completeCheck(false)
        })
    },
    onRegisterError(error) {
      console.error('Não foi possível registrar o service worker.', error)
      completeCheck(false)
    },
  })

  function close() {
    setNeedRefresh(false)
    setUpdateAvailable(false)
    onDismiss?.()
  }

  return (
    <div className="PWABadge" aria-live="polite">
      {(needRefresh || updateAvailable) && (
        <div className="PWABadge-toast" role="status" aria-labelledby="toast-message">
          <div className="PWABadge-message">
            <span id="toast-message">
              Há uma nova versão disponível. Você pode atualizar agora ou continuar; esta tela seguirá para o login em 15 segundos.
            </span>
          </div>
          <div className="PWABadge-buttons">
            <button className="PWABadge-toast-button PWABadge-toast-button-primary" type="button" onClick={() => updateServiceWorker(true)}>Atualizar</button>
            <button className="PWABadge-toast-button" type="button" onClick={() => close()}>Depois</button>
          </div>
        </div>
      )}
    </div>
  )
}

export default PWABadge
