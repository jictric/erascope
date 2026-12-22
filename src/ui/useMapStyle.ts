import { useSyncExternalStore } from 'react';
import { mapStyle, subscribeStyle, type MapStyle } from '../theme';

/** Der gewählte Kartenstil; die Komponente zeichnet neu, sobald jemand ihn wechselt. */
export const useMapStyle = (): MapStyle => useSyncExternalStore(subscribeStyle, mapStyle);
