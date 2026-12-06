'use client'

import { Button, Modal, useModal } from '@payloadcms/ui'
import { useEffect, useId, useRef } from 'react'

export type HeldDeleteText = {
  title: string
  body: string
  confirm: string
  cancel: string
}

/** Asks before a delete is sent for review, in the style of the delete dialog. */
export function HeldDeleteDialog({
  text,
  onConfirm,
  onClose,
}: {
  text: HeldDeleteText
  onConfirm: () => void
  onClose: () => void
}) {
  const { openModal, closeModal, isModalOpen } = useModal()
  const slug = `held-delete-${useId()}`
  const open = isModalOpen(slug)
  const opened = useRef(false)

  useEffect(() => openModal(slug), [openModal, slug])
  // Payload closes a modal on Escape itself: the host hears it here.
  useEffect(() => {
    if (open) opened.current = true
    else if (opened.current) onClose()
  }, [open, onClose])

  return (
    <Modal
      aria-labelledby={`${slug}-title`}
      className="confirmation-modal"
      closeOnBlur={false}
      slug={slug}
    >
      <div className="confirmation-modal__wrapper">
        <div className="confirmation-modal__content">
          <h1 id={`${slug}-title`}>{text.title}</h1>
          <p>{text.body}</p>
        </div>
        <div className="confirmation-modal__controls">
          <Button
            buttonStyle="secondary"
            onClick={() => closeModal(slug)}
            size="large"
            type="button"
          >
            {text.cancel}
          </Button>
          <Button
            onClick={() => {
              onConfirm()
              closeModal(slug)
            }}
            size="large"
            type="button"
          >
            {text.confirm}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
