import EditorLeftSidebarShell from './EditorLeftSidebarShell';
import EditorLeftMainPanel from './EditorLeftMainPanel';
import EditorLeftEditInfoPanel from './EditorLeftEditInfoPanel';
import EditorLeftBpmPanel from './EditorLeftBpmPanel';
import EditorLeftSpeedPanel from './EditorLeftSpeedPanel';
import EditorLeftCurveSpeedPanel from './EditorLeftCurveSpeedPanel';
import EditorLeftCurvePanel from './EditorLeftCurvePanel';
import EditorLeftUtilityPanel from './EditorLeftUtilityPanel';
import EditorLeftPersistentControls from './EditorLeftPersistentControls';

export default function EditorLeftSidebar(props: any) {
  const {
    isLeftPanelCompact,
    isLeftPanelContentVisible,
    toggleLeftPanelCompact,
  } = props;

  return (
    <EditorLeftSidebarShell
      isLeftPanelCompact={isLeftPanelCompact}
      isLeftPanelContentVisible={isLeftPanelContentVisible}
      toggleLeftPanelCompact={toggleLeftPanelCompact}
    >
      <div className="min-h-0 flex-1 overflow-hidden">
        <EditorLeftMainPanel {...props} />
        <EditorLeftEditInfoPanel {...props} />
        <EditorLeftBpmPanel {...props} />
        <EditorLeftSpeedPanel {...props} />
        <EditorLeftCurveSpeedPanel {...props} />
        <EditorLeftCurvePanel {...props} />
        <EditorLeftUtilityPanel {...props} />
      </div>
      <EditorLeftPersistentControls {...props} />
    </EditorLeftSidebarShell>
  );
}
