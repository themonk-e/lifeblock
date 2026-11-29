import { Capacitor, registerPlugin } from '@capacitor/core';
import { TrackingCategory } from '../core/types';

export interface WidgetSnapshot {
  isActive: boolean;
  activeSessionId: string | null;
  activeCategory: TrackingCategory | null;
  activeStartAt: string | null;
  nextBlockId: string | null;
  nextCategory: TrackingCategory | null;
  nextPlannedStartLabel: string | null;
  nextPlannedEndLabel: string | null;
  todayFocusSeconds: number;
  todayWalkSeconds: number;
  updatedAt: string;
}

export interface PendingWidgetAction {
  action: 'START' | 'COMPLETE';
  timestampUtc: string;
  blockId: string | null;
  category: TrackingCategory;
}

interface WidgetBridgePluginInterface {
  updateWidgetSnapshot(options: { snapshotJson: string }): Promise<void>;
  drainPendingActions(): Promise<{ actionsJson: string }>;
}

const WidgetBridgePlugin = registerPlugin<WidgetBridgePluginInterface>('WidgetBridge');

export async function pushWidgetSnapshot(snapshot: WidgetSnapshot): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    return;
  }
  try {
    await WidgetBridgePlugin.updateWidgetSnapshot({
      snapshotJson: JSON.stringify(snapshot),
    });
  } catch {
    // Non-fatal on web or if plugin unavailable
  }
}

export async function drainWidgetPendingActions(): Promise<PendingWidgetAction[]> {
  if (!Capacitor.isNativePlatform()) {
    return [];
  }
  try {
    const { actionsJson } = await WidgetBridgePlugin.drainPendingActions();
    const parsed = JSON.parse(actionsJson);
    return Array.isArray(parsed) ? (parsed as PendingWidgetAction[]) : [];
  } catch {
    return [];
  }
}
