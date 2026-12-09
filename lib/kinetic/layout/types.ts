/** World-space coordinates in metres; origin top-left, +x right, +y down. */
export interface Vector2 {
  readonly x: number;
  readonly y: number;
}

export interface Rectangle {
  /** Centre of the rectangle in world coordinates. */
  readonly center: Vector2;
  readonly widthMeters: number;
  readonly heightMeters: number;
  /** Clockwise rotation about the centre, in radians. */
  readonly rotationRadians: number;
}

export type ObstacleGeometry =
  | { readonly kind: "rectangle"; readonly rectangle: Rectangle }
  | { readonly kind: "circle"; readonly center: Vector2; readonly radiusMeters: number };

interface VenueObjectBase {
  readonly id: string;
  readonly label: string;
}

export interface Wall extends VenueObjectBase {
  readonly kind: "wall";
  readonly start: Vector2;
  readonly end: Vector2;
  readonly thicknessMeters: number;
}

export interface Obstacle extends VenueObjectBase {
  readonly kind: "obstacle";
  readonly geometry: ObstacleGeometry;
}

export interface Entrance extends VenueObjectBase {
  readonly kind: "entrance";
  readonly area: Rectangle;
}

export interface Exit extends VenueObjectBase {
  readonly kind: "exit";
  readonly area: Rectangle;
}

export interface SpawnZone extends VenueObjectBase {
  readonly kind: "spawn-zone";
  readonly area: Rectangle;
}

export interface Destination extends VenueObjectBase {
  readonly kind: "destination";
  readonly area: Rectangle;
}

export type VenueObject =
  | Wall
  | Obstacle
  | Entrance
  | Exit
  | SpawnZone
  | Destination;

export type VenueObjectKind = VenueObject["kind"];

export interface VenueLayout {
  readonly schemaVersion: 1;
  readonly id: string;
  readonly name: string;
  readonly widthMeters: number;
  readonly heightMeters: number;
  readonly objects: readonly VenueObject[];
}
