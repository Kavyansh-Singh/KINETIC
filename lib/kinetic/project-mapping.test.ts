import { describe, expect, it } from "vitest";
import { mapProject, nextUpdatedAt } from "./project-mapping";
import { createVenue } from "./venue";

const row = {
  id: "123e4567-e89b-42d3-a456-426614174000",
  name: "Festival",
  layout_json: createVenue("festival"),
  updated_at: "2026-12-09T12:00:00+00:00",
  simulation_runs: [{ count: 3 }],
};
describe("venue database adapter", () => {
  it("maps the existing schema to the frontend project", () => {
    const project = mapProject(row);
    expect(project.venue).toEqual(row.layout_json);
    expect(project.simulationCount).toBe(3);
    expect(project.layoutIssue).toBeUndefined();
  });
  it("flags unsupported layouts without treating them as editable blank venues", () => {
    expect(mapProject({ ...row, layout_json: {} }).layoutIssue).toBeTruthy();
    expect(mapProject({ ...row, layout_json: { customGeometry: true } }).layoutIssue).toBeTruthy();
  });
  it("advances timestamps even if the prior version is ahead of the local clock", () => {
    const previous = "2099-01-01T00:00:00.123456+00:00";
    expect(Date.parse(nextUpdatedAt(previous))).toBeGreaterThan(Date.parse(previous));
  });
});
