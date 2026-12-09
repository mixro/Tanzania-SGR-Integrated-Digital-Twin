export type Priority = 'HIGH' | 'MEDIUM' | 'LOW';
export type AlarmState = 'active' | 'acknowledged' | 'cleared';
export type Department = 'electrical' | 'operations' | 'mechanical' | 'signalling';

export interface Alarm {
  id: string; // stable key, e.g. "TPS-3:loading-high"
  asset: string;
  department: Department;
  priority: Priority;
  text: string;
  raisedAt: number; // sim seconds
  state: AlarmState;
  clearedAt?: number;
}

export interface SimEvent {
  t: number;
  department: Department | 'system';
  text: string;
}

/** Shared alarm list: every department raises and reads alarms through this. */
export class AlarmManager {
  alarms = new Map<string, Alarm>();
  events: SimEvent[] = [];
  private seen = new Set<string>();

  begin() {
    this.seen.clear();
  }

  /** Assert a condition is present this step. Raises the alarm if it is new. */
  assert(now: number, a: Omit<Alarm, 'raisedAt' | 'state'>) {
    this.seen.add(a.id);
    const ex = this.alarms.get(a.id);
    if (ex && ex.state !== 'cleared') {
      ex.text = a.text;
      return;
    }
    this.alarms.set(a.id, { ...a, raisedAt: now, state: 'active' });
    this.log(now, a.department, `ALARM ${a.priority}: ${a.text}`);
  }

  /** Clear alarms whose conditions were not asserted this step. */
  end(now: number) {
    for (const a of this.alarms.values()) {
      if (a.state !== 'cleared' && !this.seen.has(a.id)) {
        a.state = 'cleared';
        a.clearedAt = now;
        this.log(now, a.department, `Cleared: ${a.text}`);
      }
    }
    // keep the list bounded: drop alarms cleared more than 30 min ago
    for (const [k, a] of this.alarms) if (a.state === 'cleared' && now - (a.clearedAt ?? now) > 1800) this.alarms.delete(k);
  }

  acknowledge(id: string, now: number) {
    const a = this.alarms.get(id);
    if (a && a.state === 'active') {
      a.state = 'acknowledged';
      this.log(now, a.department, `Acknowledged: ${a.text}`);
    }
  }

  log(t: number, department: SimEvent['department'], text: string) {
    this.events.push({ t, department, text });
    if (this.events.length > 300) this.events.splice(0, this.events.length - 300);
  }
}
