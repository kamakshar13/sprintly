// In-memory event bus for local single-instance real-time updates
// Used alongside SSE endpoint for pushing changes to connected clients

type EventCallback = () => void;

class EventEmitter {
  private listeners: EventCallback[] = [];

  subscribe(callback: EventCallback): () => void {
    this.listeners.push(callback);
    return () => {
      const index = this.listeners.indexOf(callback);
      if (index > -1) {
        this.listeners.splice(index, 1);
      }
    };
  }

  emit(): void {
    this.listeners.forEach(callback => callback());
  }
}

export const eventBus = new EventEmitter();

export function notifyChange(): void {
  eventBus.emit();
}
