import { motion } from 'motion/react';
import EditorModal from './EditorModal';
import EditorOverlays from './EditorOverlays';
import EditorTopBar from './EditorTopBar';
import EditorPerformanceStats from './EditorPerformanceStats';
import EditorLeftSidebar from './EditorLeftSidebar';
import EditorPreviewSidebar from './EditorPreviewSidebar';
import EditorCanvasStage from './EditorCanvasStage';
import EditorRightSidebar from './EditorRightSidebar';
import EditorNscToolModal from './EditorNscToolModal';
import EditorNoteMultiEditModal from './EditorNoteMultiEditModal';
import EditorCameraRotationToolModal from './EditorCameraRotationToolModal';
import EditorTutorialOverlay from './EditorTutorialOverlay';
import { translations } from '../lang';
import { getActiveTutorialStep, isTutorialRegionFocused } from '../editor/tutorial';
import type { TutorialRegion } from '../editor/tutorial';
import {
  dialogFooterClassName,
  dialogHeaderClassName,
  dialogSurfaceClassName,
  getDialogMotionProps,
  getOverlayClassName,
  getOverlayMotionProps,
} from './editorDesign';

export default function EditorLayout(props: any) {
  const {
    mode,
    onBack,
    isModalOpen,
    setIsModalOpen,
    formData,
    setFormData,
    invalidMetadataFields,
    showMetadataFieldValidation,
    handleMetadataFieldKeyDown,
    handleConfirm,
    isProjectAudioConverting,
    isAudioOffsetNoticeOpen,
    setIsAudioOffsetNoticeOpen,
    projectData,
    playbackAudioUrl,
    audioRef,
    onAudioLoadedMetadata,
    isExitWarningOpen,
    isSettingsOpen,
    isHelpOpen,
    isDr3FpPreviewInfoOpen,
    dr3FpPreviewStatus,
    dr3FpPreviewLogs,
    isExitWarningEnabled,
    isBackdropBlurDisabled,
    isAnimationDisabled,
    isScrollDirectionInverted,
    areTimingChangeIndicatorsAdjusted,
    isEditorJudgementGlowEnabled,
    isVSyncEnabled,
    isDr3FpPreviewEnabled,
    isPreviewPrecomputeEnabled,
    isLanguageMenuOpen,
    isSelectionTypeMenuOpen,
    isStatisticsRefreshRateMenuOpen,
    language,
    selectionType,
    statisticsRefreshRate,
    musicVolume,
    audioCalibrationMs,
    tapSoundVolume,
    flickSoundVolume,
    isPreviewSpritesEnabled,
    isPreviewHitFxEnabled,
    isPreviewChartSpeedChangesEnabled,
    isPreviewCameraTiltEnabled,
    isPreviewCameraMovementEnabled,
    isPreviewNoteSpeedChangesEnabled,
    isPreviewNoteAppearModeEnabled,
    setIsExitWarningOpen,
    setIsSettingsOpen,
    setIsHelpOpen,
    setIsDr3FpPreviewInfoOpen,
    setIsExitWarningEnabled,
    setIsBackdropBlurDisabled,
    setIsAnimationDisabled,
    setIsScrollDirectionInverted,
    setAreTimingChangeIndicatorsAdjusted,
    setIsEditorJudgementGlowEnabled,
    setIsVSyncEnabled,
    setIsDr3FpPreviewEnabled,
    setIsPreviewPrecomputeEnabled,
    setIsLanguageMenuOpen,
    setIsSelectionTypeMenuOpen,
    setIsStatisticsRefreshRateMenuOpen,
    setLanguage,
    setSelectionType,
    setStatisticsRefreshRate,
    setMusicVolume,
    setAudioCalibrationMs,
    setTapSoundVolume,
    setFlickSoundVolume,
    setIsPreviewSpritesEnabled,
    setIsPreviewHitFxEnabled,
    setIsPreviewChartSpeedChangesEnabled,
    setIsPreviewCameraTiltEnabled,
    setIsPreviewCameraMovementEnabled,
    setIsPreviewNoteSpeedChangesEnabled,
    setIsPreviewNoteAppearModeEnabled,
    tierBadge,
    isXPositionGridEnabled,
    isOutOfBoundsPlacementEnabled,
    isPlaying,
    isPlaybackSpeedMenuOpen,
    isPreviewMode,
    isExportMenuOpen,
    isPreviewMenuOpen,
    isExportDisabled,
    hasExportAudioFile,
    hasExportIncompatibleTimeSignature,
    hasUnsupportedFormattedExportNoteTypes,
    duration,
    currentTime,
    timelinePositionLabel,
    effectiveGridZoom,
    pixelsPerBeat,
    playbackSpeed,
    bpmChanges,
    progressBarRef,
    timeDisplayRef,
    isDraggingProgress,
    isProgressBarInteractive,
    openExitWarning,
    togglePlay,
    handleSeekChange,
    beginProgressSeek,
    finishProgressSeek,
    setIsXPositionGridEnabled,
    setIsOutOfBoundsPlacementEnabled,
    setIsExportMenuOpen,
    setIsPlaybackSpeedMenuOpen,
    setIsPreviewMenuOpen,
    changePlaybackSpeed,
    openHelp,
    openSettings,
    togglePreviewMode,
    previewDr3Fp,
    exportRaw,
    exportDr3Viewer,
    exportDr3Fp,
    exportChartData,
    fps,
    renderedObjects,
    isDevModeEnabled,
    devStatsRefs,
    onToggleDevMode,
    onPerformanceStatsMouseEnter,
    onPerformanceStatsMouseLeave,
    leftSidebarProps,
    canvasStageProps,
    rightSidebarProps,
    nscToolProps,
    noteMultiEditProps,
    cameraRotationToolProps,
    tutorialSession,
    setTutorialSession,
    exitTutorial,
  } = props;
  const text = translations;
  const overlayMotionProps = getOverlayMotionProps(isAnimationDisabled);
  const dialogMotionProps = getDialogMotionProps(isAnimationDisabled);
  const activeTutorialStep = getActiveTutorialStep(tutorialSession);
  const focusedTutorialRegions = activeTutorialStep?.focusTargets ?? [];
  const shouldKeepTutorialRegionAvailable = (region: TutorialRegion) => (
    isTutorialRegionFocused(tutorialSession, region)
    || (region === 'rightSidebar' && focusedTutorialRegions.includes('selectedNoteTypeIndicator'))
  );
  const getTutorialRegionClassName = (region: TutorialRegion) => (
    activeTutorialStep && !shouldKeepTutorialRegionAvailable(region)
      ? 'opacity-30 pointer-events-none select-none transition-opacity'
      : 'relative z-30 transition-opacity'
  );
  const goToPreviousTutorialStep = () => {
    setTutorialSession?.((current: any) => current
      ? {
          ...current,
          currentStepIndex: Math.max(0, current.currentStepIndex - 1),
        }
      : current);
  };
  const goToNextTutorialStep = () => {
    setTutorialSession?.((current: any) => current
      ? current.currentStepIndex >= current.steps.length - 1
        ? null
        : {
          ...current,
          currentStepIndex: current.currentStepIndex + 1,
        }
      : current);
  };
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: isAnimationDisabled ? 0 : 0.3 }}
      className={`h-screen overflow-hidden bg-neutral-950 text-neutral-50 flex flex-col font-sans ${isAnimationDisabled ? 'app-animations-disabled' : ''}`}
    >
      {playbackAudioUrl && (
        <audio 
          ref={audioRef} 
          src={playbackAudioUrl} 
          onLoadedMetadata={(e) => {
            onAudioLoadedMetadata(e.currentTarget);
          }}
        />
      )}

      {/* Modal */}
      <EditorModal 
        isOpen={isModalOpen} 
        isBackdropBlurDisabled={isBackdropBlurDisabled}
        isAnimationDisabled={isAnimationDisabled}
        isConfirming={isProjectAudioConverting}
        onClose={() => {
          if (mode === 'new') {
            onBack();
            return;
          }
          setIsModalOpen(false);
        }}
        onConfirm={handleConfirm}
        formData={formData}
        setFormData={setFormData}
        invalidMetadataFields={invalidMetadataFields}
        showMetadataFieldValidation={showMetadataFieldValidation}
        handleMetadataFieldKeyDown={handleMetadataFieldKeyDown}
      />

      {isProjectAudioConverting && (
        <motion.div
          className={`${getOverlayClassName(isBackdropBlurDisabled, isAnimationDisabled, 'z-[60]')} text-neutral-100`}
          {...overlayMotionProps}
        >
          <motion.div className={`w-full max-w-sm p-5 ${dialogSurfaceClassName}`} {...dialogMotionProps}>
            <div className="mb-3 h-1 overflow-hidden rounded-full bg-neutral-800">
              <div className="h-full w-1/2 animate-pulse rounded-full bg-indigo-500" />
            </div>
            <div className="text-sm font-semibold text-white">{text.editorLayout.convertingAudio}</div>
            <div className="mt-1 text-sm text-neutral-400">
              {text.editorLayout.convertingAudioMessage}
            </div>
          </motion.div>
        </motion.div>
      )}

      {isAudioOffsetNoticeOpen && (
        <motion.div
          className={`${getOverlayClassName(isBackdropBlurDisabled, isAnimationDisabled, 'z-[60]')} text-neutral-100`}
          {...overlayMotionProps}
          onMouseDown={() => setIsAudioOffsetNoticeOpen(false)}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="audio-offset-notice-title"
            className={`w-full max-w-md ${dialogSurfaceClassName}`}
            {...dialogMotionProps}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className={dialogHeaderClassName}>
              <div className="text-sm font-semibold uppercase tracking-wider text-amber-300">{text.editorLayout.audioConverted}</div>
              <h2 id="audio-offset-notice-title" className="mt-2 text-xl font-semibold text-white">
                {text.editorLayout.reviewChartOffset}
              </h2>
            </div>
            <p className="px-6 py-6 text-sm leading-6 text-neutral-300">
              {text.editorLayout.reviewChartOffsetDescription}
            </p>
            <div className={`${dialogFooterClassName} flex gap-3`}>
              <button
                type="button"
                onClick={() => {
                  setIsAudioOffsetNoticeOpen(false);
                  leftSidebarProps?.setActiveLeftPanel?.('bpmTiming');
                }}
                className="flex-1 rounded-lg bg-indigo-500 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-indigo-600"
              >
                {text.editorLayout.openOffset}
              </button>
              <button
                type="button"
                onClick={() => setIsAudioOffsetNoticeOpen(false)}
                className="flex-1 rounded-lg border border-neutral-700 bg-neutral-800 px-4 py-3 text-sm font-semibold text-neutral-200 transition-colors hover:bg-neutral-700"
              >
                {text.editorLayout.dismiss}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}

      <EditorNscToolModal {...nscToolProps} />
      <EditorNoteMultiEditModal {...noteMultiEditProps} />
      <EditorCameraRotationToolModal {...cameraRotationToolProps} />

      <EditorOverlays
        isExitWarningOpen={isExitWarningOpen}
        isSettingsOpen={isSettingsOpen}
        isHelpOpen={isHelpOpen}
        isDr3FpPreviewInfoOpen={isDr3FpPreviewInfoOpen}
        dr3FpPreviewStatus={dr3FpPreviewStatus}
        dr3FpPreviewLogs={dr3FpPreviewLogs}
        isExitWarningEnabled={isExitWarningEnabled}
        isBackdropBlurDisabled={isBackdropBlurDisabled}
        isAnimationDisabled={isAnimationDisabled}
        isScrollDirectionInverted={isScrollDirectionInverted}
        areTimingChangeIndicatorsAdjusted={areTimingChangeIndicatorsAdjusted}
        isEditorJudgementGlowEnabled={isEditorJudgementGlowEnabled}
        isVSyncEnabled={isVSyncEnabled}
        isDr3FpPreviewEnabled={isDr3FpPreviewEnabled}
        isPreviewPrecomputeEnabled={isPreviewPrecomputeEnabled}
        isLanguageMenuOpen={isLanguageMenuOpen}
        isSelectionTypeMenuOpen={isSelectionTypeMenuOpen}
        isStatisticsRefreshRateMenuOpen={isStatisticsRefreshRateMenuOpen}
        language={language}
        selectionType={selectionType}
        statisticsRefreshRate={statisticsRefreshRate}
        musicVolume={musicVolume}
        audioCalibrationMs={audioCalibrationMs}
        tapSoundVolume={tapSoundVolume}
        flickSoundVolume={flickSoundVolume}
        setIsExitWarningOpen={setIsExitWarningOpen}
        setIsSettingsOpen={setIsSettingsOpen}
        setIsHelpOpen={setIsHelpOpen}
        setIsDr3FpPreviewInfoOpen={setIsDr3FpPreviewInfoOpen}
        setIsExitWarningEnabled={setIsExitWarningEnabled}
        setIsBackdropBlurDisabled={setIsBackdropBlurDisabled}
        setIsAnimationDisabled={setIsAnimationDisabled}
        setIsScrollDirectionInverted={setIsScrollDirectionInverted}
        setAreTimingChangeIndicatorsAdjusted={setAreTimingChangeIndicatorsAdjusted}
        setIsEditorJudgementGlowEnabled={setIsEditorJudgementGlowEnabled}
        setIsVSyncEnabled={setIsVSyncEnabled}
        setIsDr3FpPreviewEnabled={setIsDr3FpPreviewEnabled}
        setIsPreviewPrecomputeEnabled={setIsPreviewPrecomputeEnabled}
        setIsLanguageMenuOpen={setIsLanguageMenuOpen}
        setIsSelectionTypeMenuOpen={setIsSelectionTypeMenuOpen}
        setIsStatisticsRefreshRateMenuOpen={setIsStatisticsRefreshRateMenuOpen}
        setLanguage={setLanguage}
        setSelectionType={setSelectionType}
        setStatisticsRefreshRate={setStatisticsRefreshRate}
        setMusicVolume={setMusicVolume}
        setAudioCalibrationMs={setAudioCalibrationMs}
        setTapSoundVolume={setTapSoundVolume}
        setFlickSoundVolume={setFlickSoundVolume}
        isDevModeEnabled={isDevModeEnabled}
        onToggleDevMode={onToggleDevMode}
        onBack={onBack}
      />

      {/* Top Navigation Bar */}
      <div className={`${getTutorialRegionClassName('topBar')} ${isExportMenuOpen || isPreviewMenuOpen || isPlaybackSpeedMenuOpen ? 'z-50' : ''}`}>
        <EditorTopBar
          projectData={projectData}
          tierBadge={tierBadge}
          isXPositionGridEnabled={isXPositionGridEnabled}
          isOutOfBoundsPlacementEnabled={isOutOfBoundsPlacementEnabled}
          isPlaying={isPlaying}
          isPlaybackSpeedMenuOpen={isPlaybackSpeedMenuOpen}
          isHelpOpen={isHelpOpen}
          isSettingsOpen={isSettingsOpen}
          isPreviewMode={isPreviewMode}
          isDr3FpPreviewEnabled={isDr3FpPreviewEnabled}
          isBackdropBlurDisabled={isBackdropBlurDisabled}
          isAnimationDisabled={isAnimationDisabled}
          isExportMenuOpen={isExportMenuOpen}
          isPreviewMenuOpen={isPreviewMenuOpen}
          isExportDisabled={isExportDisabled}
          hasExportAudioFile={hasExportAudioFile}
          hasExportIncompatibleTimeSignature={hasExportIncompatibleTimeSignature}
          hasUnsupportedFormattedExportNoteTypes={hasUnsupportedFormattedExportNoteTypes}
          duration={duration}
          currentTime={currentTime}
          timelinePositionLabel={timelinePositionLabel}
          effectiveGridZoom={effectiveGridZoom}
          pixelsPerBeat={pixelsPerBeat}
          playbackSpeed={playbackSpeed}
          bpmChanges={bpmChanges}
          progressBarRef={progressBarRef}
          timeDisplayRef={timeDisplayRef}
          isDraggingProgress={isDraggingProgress}
          isProgressBarInteractive={isProgressBarInteractive}
          openExitWarning={openExitWarning}
          togglePlay={togglePlay}
          handleSeekChange={handleSeekChange}
          beginProgressSeek={beginProgressSeek}
          finishProgressSeek={finishProgressSeek}
          setIsXPositionGridEnabled={setIsXPositionGridEnabled}
          setIsOutOfBoundsPlacementEnabled={setIsOutOfBoundsPlacementEnabled}
          setIsExportMenuOpen={setIsExportMenuOpen}
          setIsPlaybackSpeedMenuOpen={setIsPlaybackSpeedMenuOpen}
          setIsPreviewMenuOpen={setIsPreviewMenuOpen}
          changePlaybackSpeed={changePlaybackSpeed}
          openHelp={openHelp}
          openSettings={openSettings}
          togglePreviewMode={togglePreviewMode}
          previewDr3Fp={previewDr3Fp}
          exportRaw={exportRaw}
          exportDr3Viewer={exportDr3Viewer}
          exportDr3Fp={exportDr3Fp}
          exportChartData={exportChartData}
        />
      </div>

      {projectData && (
        <EditorPerformanceStats
          fps={fps}
          renderedObjects={renderedObjects}
          isBackdropBlurDisabled={isBackdropBlurDisabled}
          isDevModeEnabled={isDevModeEnabled}
          devStatsRefs={devStatsRefs}
          onMouseEnter={onPerformanceStatsMouseEnter}
          onMouseLeave={onPerformanceStatsMouseLeave}
        />
      )}

      {/* Main Editor Area */}
      <main className="flex-1 flex overflow-hidden min-h-0">
        {/* Left Sidebar - General Functions */}
        {!isPreviewMode && (
          <div className={`h-full ${getTutorialRegionClassName('leftSidebar')}`}>
            <EditorLeftSidebar {...leftSidebarProps} />
          </div>
        )}

        {isPreviewMode && (
          <div className={`h-full ${getTutorialRegionClassName('previewSidebar')}`}>
            <EditorPreviewSidebar
              isLeftPanelCompact={leftSidebarProps.isLeftPanelCompact}
              isLeftPanelContentVisible={leftSidebarProps.isLeftPanelContentVisible}
              toggleLeftPanelCompact={leftSidebarProps.toggleLeftPanelCompact}
              isPreviewSpritesEnabled={isPreviewSpritesEnabled}
              isPreviewHitFxEnabled={isPreviewHitFxEnabled}
              isPreviewChartSpeedChangesEnabled={isPreviewChartSpeedChangesEnabled}
              isPreviewCameraTiltEnabled={isPreviewCameraTiltEnabled}
              isPreviewCameraMovementEnabled={isPreviewCameraMovementEnabled}
              isPreviewNoteSpeedChangesEnabled={isPreviewNoteSpeedChangesEnabled}
              isPreviewNoteAppearModeEnabled={isPreviewNoteAppearModeEnabled}
              setIsPreviewSpritesEnabled={setIsPreviewSpritesEnabled}
              setIsPreviewHitFxEnabled={setIsPreviewHitFxEnabled}
              setIsPreviewChartSpeedChangesEnabled={setIsPreviewChartSpeedChangesEnabled}
              setIsPreviewCameraTiltEnabled={setIsPreviewCameraTiltEnabled}
              setIsPreviewCameraMovementEnabled={setIsPreviewCameraMovementEnabled}
              setIsPreviewNoteSpeedChangesEnabled={setIsPreviewNoteSpeedChangesEnabled}
              setIsPreviewNoteAppearModeEnabled={setIsPreviewNoteAppearModeEnabled}
            />
          </div>
        )}

        <div className={`min-w-0 flex flex-1 ${getTutorialRegionClassName('canvas')}`}>
          <EditorCanvasStage {...canvasStageProps} />
        </div>

        {/* Right Sidebar - Properties */}
        <div className={`h-full ${getTutorialRegionClassName('rightSidebar')}`}>
          <EditorRightSidebar
            {...rightSidebarProps}
            isPreviewMode={isPreviewMode}
            tutorialFocusTargets={focusedTutorialRegions}
          />
        </div>
      </main>

      {activeTutorialStep && (
        <EditorTutorialOverlay
          currentStep={activeTutorialStep}
          currentStepIndex={tutorialSession.currentStepIndex}
          stepCount={tutorialSession.steps.length}
          isAnimationDisabled={isAnimationDisabled}
          canGoBack={tutorialSession.currentStepIndex > 0}
          onBack={goToPreviousTutorialStep}
          onSkip={goToNextTutorialStep}
          onExit={exitTutorial}
        />
      )}
    </motion.div>
  );
}
