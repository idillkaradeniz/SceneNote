// SceneNote diary card actions: confirmed delete (FR-03, FR-07).
// Edit needs no code here: each card's Edit link already opens movie.html?id=<id>.
//
// Selectors (docs/ui.md, diary.html): #diary-list, button[data-action="delete"],
// #delete-modal, #delete-modal-title, #delete-confirm, #diary-message.

import { showMessage } from "./form.js";

export const DELETED_TEXT = "Movie deleted.";
export const DELETE_ERROR_TEXT = "Movie not deleted. Check your connection and try again.";

// deleteEntry: async (id) => void, rejects when the delete fails.
// modal: { show(), hide(), onHidden(callback) } for #delete-modal.
// afterDelete: called after a card is removed, so the page can update the count and states.
export function attachDiaryActions(doc, { deleteEntry, modal, afterDelete = () => {} }) {
  const list = doc.querySelector("#diary-list");
  const modalTitle = doc.querySelector("#delete-modal-title");
  const confirmButton = doc.querySelector("#delete-confirm");
  const message = doc.querySelector("#diary-message");
  let pending = null;

  list.addEventListener("click", (event) => {
    const button = event.target.closest('[data-action="delete"]');
    if (!button) return;
    const card = button.closest(".ticket");
    pending = {
      id: card.dataset.entryId,
      item: card.closest("li") ?? card,
    };
    modalTitle.textContent = card.querySelector('.ticket-title [data-field="title"]')?.textContent || "this entry";
    message.hidden = true;
    modal.show();
  });

  // "Keep movie", the close button, Esc or a click outside: nothing is deleted.
  modal.onHidden(() => {
    if (!confirmButton.disabled) pending = null;
  });

  confirmButton.addEventListener("click", async () => {
    if (!pending || confirmButton.disabled) return;
    const { id, item } = pending;
    confirmButton.disabled = true;
    try {
      await deleteEntry(id);
    } catch (error) {
      console.error("SceneNote: movie not deleted", error);
      confirmButton.disabled = false;
      modal.hide();
      showMessage(message, DELETE_ERROR_TEXT, "error");
      return;
    }
    confirmButton.disabled = false;
    pending = null;
    modal.hide();
    item.remove();
    afterDelete();
    showMessage(message, DELETED_TEXT, "success");
  });
}

// Bootstrap 5 modal wrapped in the small interface above.
function bootstrapModal(element) {
  const instance = window.bootstrap.Modal.getOrCreateInstance(element);
  return {
    show: () => instance.show(),
    hide: () => instance.hide(),
    onHidden: (callback) => element.addEventListener("hidden.bs.modal", callback),
  };
}

if (typeof document !== "undefined" && document.body?.dataset.page === "diary") {
  const [{ deleteEntry }, { countLabel, showState }] = await Promise.all([
    import("./data.js"),
    import("./diary.js"),
  ]);
  attachDiaryActions(document, {
    deleteEntry,
    modal: bootstrapModal(document.querySelector("#delete-modal")),
    afterDelete: () => {
      const remaining = document.querySelectorAll("#diary-list .ticket").length;
      document.querySelector("#diary-count").textContent = countLabel(remaining);
      if (remaining === 0) showState("empty");
    },
  });
}
