import React from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import * as Tooltip from "@radix-ui/react-tooltip";
import { Check, ChevronDown } from "lucide-react";
import { useI18nContext } from "../../i18n/i18n-react";
import { useActiveMode, useLightspearStore } from "../../store/useLightspearStore";
import {
  PRIMARY_TOOLBAR_TOOLS,
  TOOL_GROUPS,
  type GeometryToolModule,
  type ToolGroupId,
} from "../toolsCatalog";

export interface GeometryToolbarProps {
  className?: string;
}

const PRIMARY_MODES = new Set<number>(PRIMARY_TOOLBAR_TOOLS.map((t) => t.mode));

const TOOLBAR_SCROLL_STYLE: React.CSSProperties = {
  flexWrap: "nowrap",
  overflowX: "auto",
  overflowY: "hidden",
  scrollBehavior: "smooth",
  overscrollBehaviorX: "contain",
};

function selectMode(mode: number): void {
  void useLightspearStore.getState().setMode(mode);
}

/** Representative tool glyph shown on each group dropdown trigger when none of its nested tools is active */
function getGroupLeadTool(groupId: ToolGroupId, tools: GeometryToolModule[]): GeometryToolModule {
  switch (groupId) {
    case "basic":
      return tools.find((t) => t.id === "intersect") ?? tools[0];
    case "lines":
      return tools.find((t) => t.id === "line") ?? tools[0];
    case "construct":
      return tools.find((t) => t.id === "perpendicular") ?? tools[0];
    case "circles":
      return tools.find((t) => t.id === "compass") ?? tools[0];
    case "measure":
      return tools.find((t) => t.id === "distance") ?? tools[0];
  }
}

export const GeometryToolbar: React.FC<GeometryToolbarProps> = React.memo(
  function GeometryToolbar({ className }: GeometryToolbarProps) {
    const activeMode = useActiveMode();
    const { LL } = useI18nContext();

    return (
      <div
        className={className ? `ls-geo-toolbar ${className}` : "ls-geo-toolbar"}
        style={TOOLBAR_SCROLL_STYLE}
        role="toolbar"
        aria-label={LL.tools.groups.construct()}
      >
        <div className="ls-geo-primary-group">
          {PRIMARY_TOOLBAR_TOOLS.map((tool) => {
            const isActive = activeMode === tool.mode;
            const label = LL.tools[tool.i18nKey].label();
            const Glyph = tool.Glyph;
            return (
              <Tooltip.Root key={tool.id}>
                <Tooltip.Trigger asChild>
                  <button
                    type="button"
                    data-tool-id={tool.id}
                    aria-label={label}
                    aria-pressed={isActive}
                    className={`ls-geo-tool-btn${isActive ? " active" : ""}`}
                    onClick={() => selectMode(tool.mode)}
                  >
                    <Glyph active={isActive} size={20} />
                  </button>
                </Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Content className="ls-tooltip" side="bottom" sideOffset={6}>
                    <span>{label}</span>
                    {tool.shortcut && <kbd className="ls-kbd">{tool.shortcut}</kbd>}
                    <Tooltip.Arrow className="ls-tooltip-arrow" />
                  </Tooltip.Content>
                </Tooltip.Portal>
              </Tooltip.Root>
            );
          })}
        </div>

        <span className="ls-geo-divider" aria-hidden="true" />

        <div className="ls-geo-dropdown-group">
          {TOOL_GROUPS.map((group) => {
            const menuTools = group.tools;
            if (menuTools.length === 0) return null;

            const activeInMenu = menuTools.find(
              (t) => t.mode === activeMode && !PRIMARY_MODES.has(t.mode),
            );
            const isGroupActive = Boolean(activeInMenu);
            const triggerTool = activeInMenu ?? getGroupLeadTool(group.id, menuTools);
            const TriggerGlyph = triggerTool.Glyph;
            const groupLabel = LL.tools.groups[group.id]();
            const triggerLabel = activeInMenu
              ? LL.tools[activeInMenu.i18nKey].label()
              : groupLabel;

            return (
              <DropdownMenu.Root key={group.id}>
                <DropdownMenu.Trigger asChild>
                  <button
                    type="button"
                    data-group-id={group.id}
                    className={`ls-geo-group-trigger${isGroupActive ? " active" : ""}`}
                    aria-label={isGroupActive ? `${groupLabel}: ${triggerLabel}` : groupLabel}
                  >
                    <TriggerGlyph active={isGroupActive} size={18} />
                    <span className="ls-geo-group-label">{triggerLabel}</span>
                    <ChevronDown size={13} className="ls-geo-chevron" aria-hidden="true" />
                  </button>
                </DropdownMenu.Trigger>

                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    className="ls-dropdown-content ls-geo-menu"
                    align="start"
                    sideOffset={6}
                  >
                    <DropdownMenu.Label className="ls-dropdown-label">
                      {groupLabel}
                    </DropdownMenu.Label>
                    {menuTools.map((tool) => {
                      const isToolActive = activeMode === tool.mode;
                      const Glyph = tool.Glyph;
                      const label = LL.tools[tool.i18nKey].label();
                      const hint = LL.tools[tool.i18nKey].hint();
                      return (
                        <DropdownMenu.Item
                          key={tool.id}
                          data-tool-id={tool.id}
                          className={`ls-dropdown-item ls-geo-menu-item${isToolActive ? " active" : ""}`}
                          onSelect={() => selectMode(tool.mode)}
                        >
                          <span className="ls-geo-menu-glyph">
                            <Glyph active={isToolActive} size={18} />
                          </span>
                          <span className="ls-geo-menu-text">
                            <span className="ls-geo-menu-title">{label}</span>
                            <span className="ls-geo-menu-hint">{hint}</span>
                          </span>
                          <span className="ls-geo-menu-right">
                            {tool.shortcut && (
                              <kbd className="ls-kbd ls-kbd-light">{tool.shortcut}</kbd>
                            )}
                            {isToolActive && (
                              <Check size={14} className="ls-menu-check" aria-hidden="true" />
                            )}
                          </span>
                        </DropdownMenu.Item>
                      );
                    })}
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            );
          })}
        </div>
      </div>
    );
  },
);

GeometryToolbar.displayName = "GeometryToolbar";
