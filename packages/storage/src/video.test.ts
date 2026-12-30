import { expect, test } from "bun:test";
import { parseProbe, probeVideo } from "./video";

test("without ffmpeg the video is accepted with nothing extracted", async () => {
  expect(await probeVideo(new Uint8Array([1, 2, 3]), "mp4", { ffmpeg: "qubo-no-ffmpeg", ffprobe: "qubo-no-ffprobe" })).toBeNull();
});

test("reads size and duration, turned the way a phone recorded it", () => {
  const stream = { width: 1920, height: 1080 };
  expect(parseProbe(JSON.stringify({ streams: [stream], format: { duration: "12.6" } }))).toEqual({ width: 1920, height: 1080, duration: 13 });
  expect(parseProbe(JSON.stringify({ streams: [{ ...stream, side_data_list: [{ rotation: -90 }] }], format: {} }))).toEqual({ width: 1080, height: 1920, duration: null });
  expect(parseProbe('{"streams":[]}')).toBeNull();
  expect(parseProbe("not json")).toBeNull();
});
