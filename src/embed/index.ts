import { createAgenticBridge } from "../bridge/createAgenticBridge";
import { mountWebSimpleEngine } from "../engine/loader";
import type { EngineMountOptions } from "../engine/types";
import type { LightspearController } from "../bridge/types";

export { EuclidianMode } from "../engine/types";
export type { EuclidianModeValue, EngineMountOptions, GgbApi } from "../engine/types";
export type {
  LightspearAgentCommand,
  LightspearBatchOptions,
  LightspearBridgeEvent,
  LightspearCommandDescriptor,
  LightspearCommandError,
  LightspearCommandMeta,
  LightspearCommandResult,
  LightspearCommandType,
  LightspearController,
  LightspearObjectPatch,
  LightspearSceneObject,
  LightspearSceneSnapshot,
  LightspearSliderInfo,
} from "../bridge/types";

export interface MountLightspearResult {
  controller: LightspearController;
}

/**
 * Mounts the clean-room EUPL 1.2 math engine into `host` and returns the typed
 * AgenticBridge controller.
 */
export async function mountLightspear(
  host: HTMLElement,
  options: EngineMountOptions = {},
): Promise<MountLightspearResult> {
  const mounted = await mountWebSimpleEngine(host, options);
  const controller = createAgenticBridge(mounted.api, mounted.destroy);
  return { controller };
}
