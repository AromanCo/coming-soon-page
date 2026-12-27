"use client";

import { useLayoutEffect } from "react";
import type { Liquid } from "@/lib/bottle/colour";
import { BottleLight } from "@/lib/bottle/light";
import { sharedValue } from "@/lib/shared-value";

export type Scene = {
  screen: "home" | "quiz" | "result" | "make" | "save" | "friend" | "lost";
  liquid: Liquid;
  /** Written on the label. An editable label always shows the visitor's own name. */
  name: string;
  editable?: boolean;
  /** Less light, while something of theirs is not safe yet. */
  dimmed?: boolean;
  /** Changes when the words beside the bottle change size. */
  layout?: string;
};

/** The one bottle that stays while screens change around it. */
export const currentScene = sharedValue<Scene | null>(null);
export const stageLight = new BottleLight();

/** Where the next bottle starts from, when a small one was tapped. */
export const takeOff = sharedValue<{ x: number; y: number; width: number } | null>(null);

/** Tells the bottle what this screen needs from it. */
export function useScene(scene: Scene) {
  const key = JSON.stringify(scene);
  useLayoutEffect(() => {
    currentScene.set(JSON.parse(key) as Scene);
  }, [key]);
  // Leaves in the same step in which the next screen arrives, so nothing blinks.
  useLayoutEffect(() => () => currentScene.set(null), []);
}
