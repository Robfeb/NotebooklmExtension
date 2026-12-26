import type { NotebookRef } from '../adapter/notebookId';

export interface PickerRequest {
  notebook: NotebookRef;
  x: number;
  y: number;
}

type PickerHandler = (req: PickerRequest) => void;

/**
 * Tiny pub/sub between the badge layer (plain DOM, one Shadow root per
 * notebook card) and the Preact app (which owns the assignment picker).
 */
class UiBus {
  private readonly pickerHandlers = new Set<PickerHandler>();

  onPicker(handler: PickerHandler): () => void {
    this.pickerHandlers.add(handler);
    return () => {
      this.pickerHandlers.delete(handler);
    };
  }

  requestPicker(req: PickerRequest): void {
    for (const handler of this.pickerHandlers) handler(req);
  }
}

export const uiBus = new UiBus();
