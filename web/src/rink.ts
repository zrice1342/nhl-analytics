// Half rink in feet, attacking upward toward the net. Shared by the player and team shot maps.
// Data coordinates: x_norm 0..100 (net at 89), y_norm -42.5..42.5. Screen: viewBox="-42.5 0 85 75".
export const toScreenX = (y: number) => -y
export const toScreenY = (x: number) => 100 - x

// half-rink outline: side boards, 28 ft corner radius, end boards
export const BOARDS = 'M -42.5 75 L -42.5 28 A 28 28 0 0 1 -14.5 0 L 14.5 0 A 28 28 0 0 1 42.5 28 L 42.5 75 Z'
