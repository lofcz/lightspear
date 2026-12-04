import { createAgenticBridge } from "../bridge/createAgenticBridge";
import { mountWebSimpleEngine } from "../engine/loader";
import type { EngineMountOptions } from "../engine/types";
import type { LightspearController } from "../bridge/types";

export { EuclidianMode } from "../engine/types";
export { getComputeEngine } from "../cas/cortexCas";
export type {
  CasCallOp,
  CasDifferentiateResult,
  CasEvaluateResult,
  CasExpandResult,
  CasFactorResult,
  CasSimplifyResult,
  CasSolveResult,
  ParsedCasCall,
} from "../cas/cortexCas";
export type { EuclidianModeValue, EngineMountOptions, GgbApi } from "../engine/types";
export type {
  LightspearAgentCommand,
  LightspearAxesVisible,
  LightspearBatchOptions,
  LightspearBridgeEvent,
  LightspearCasDifferentiateParams,
  LightspearCasDifferentiateResult,
  LightspearCasEvaluateParams,
  LightspearCasEvaluateResult,
  LightspearCasExpandParams,
  LightspearCasExpandResult,
  LightspearCasFactorParams,
  LightspearCasFactorResult,
  LightspearCasSimplifyParams,
  LightspearCasSimplifyResult,
  LightspearCasSolveParams,
  LightspearCasSolveResult,
  LightspearCommandDescriptor,
  LightspearCommandError,
  LightspearCommandMeta,
  LightspearCommandResult,
  LightspearCommandType,
  LightspearController,
  LightspearEvalLatexParams,
  LightspearGeometryArg,
  LightspearGeometryConstructKind,
  LightspearGeometryConstructParams,
  LightspearGeometryMeasureKind,
  LightspearGeometryMeasureParams,
  LightspearGeometryMeasureResult,
  LightspearManifest,
  LightspearObjectListFilter,
  LightspearObjectPatch,
  LightspearSceneObject,
  LightspearSceneSnapshot,
  LightspearSceneSummary,
  LightspearSceneSummaryObject,
  LightspearSceneSummarySlider,
  LightspearSetBoundsParams,
  LightspearSliderInfo,
  LightspearSliderUpdateParams,
  LightspearViewBounds,
  LightspearViewFitParams,
  LightspearViewFitResult,
  LightspearViewZoomParams,
} from "../bridge/types";

export interface MountLightspearResult {
  controller: LightspearController;
}

/**
 * Mounts the math engine into `host` and returns the typed AgenticBridge controller.
 */
export async function mountLightspear(
  host: HTMLElement,
  options: EngineMountOptions = {},
): Promise<MountLightspearResult> {
  const mounted = await mountWebSimpleEngine(host, options);
  const controller = createAgenticBridge(mounted.api, mounted.destroy);
  return { controller };
}
