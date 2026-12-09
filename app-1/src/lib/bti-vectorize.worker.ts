import { detectPlanWalls } from "./bti-vectorize";

self.onmessage = ({ data }: MessageEvent<ImageData>) => {
  self.postMessage(detectPlanWalls(data));
};
