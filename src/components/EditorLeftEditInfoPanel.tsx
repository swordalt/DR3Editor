import { useState, type ChangeEvent, type DragEvent, type KeyboardEvent } from 'react';
import { ArrowLeft, ChevronDown, ChevronRight, X } from 'lucide-react';
import CommitInput from './CommitInput';
import VirtualizedChangeList from './VirtualizedChangeList';
import { NOTE_TYPES, canTypeHaveParent } from '../constants/editorConstants';
import { stripInputWhitespace } from '../utils/inputSanitization';
import {
  CURVE_EASING_FAMILY_OPTIONS,
  CURVE_EASING_TYPE_OPTIONS,
  getCurveEasingId,
} from '../editor/editorViewConstants';
import {
  formatGroupedIds,
  formatHistoryTimestamp,
  formatNoteLane,
  operationCategoryStyles,
} from '../editor/editorHistory';
import { getBpmChangeTimepos } from '../utils/editorUtils';
import { useTranslations } from '../lang';
import type { CurveEasingFamily, CurveEasingType } from '../editor/editorLocalTypes';
import type { MetadataField } from '../editor/metadataValidation';
export default function EditorLeftEditInfoPanel(props: any) {
  const {
    isLeftPanelContentVisible,
    activeLeftPanel,
    setActiveLeftPanel,
    handleEditInfo,
    handleClearCopiedNotes,
    copiedNotesCount,
    currentParentInput,
    setCurrentParentInput,
    currentParentNote,
    selectedSingleNote,
    canUseSelectedAsParent,
    currentId,
    selectedNoteType,
    noteWidth,
    formData,
    setFormData,
    invalidMetadataFields,
    showMetadataFieldValidation,
    illustrationPreview,
    chartProjectFiles,
    isChartProjectFilesPending,
    onPreviewProjectFile,
    handleConfirm,
    offset,
    updateOffset,
    isOfficialChartFormat,
    bpmChangeGridClass,
    bpmChanges,
    changeTableJumpMarkerClass,
    jumpToNoteTime,
    getTimeFromTimepos,
    changeTableInputClass,
    updateBpmChange,
    deleteBpmChange,
    addBpmChange,
    speedChangeGridClass,
    speedChanges,
    updateSpeedChange,
    deleteSpeedChange,
    addSpeedChange,
    selectedNoteIdSet,
    curveNoteType,
    setCurveNoteType,
    notePropertyInputClass,
    curveDensityInput,
    setCurveDensityInput,
    setCurveNotesMessage,
    hasValidCurveDensity,
    parsedCurveDensity,
    curveEasingFamily,
    setCurveEasingFamily,
    curveEasingType,
    setCurveEasingType,
    handleGenerateCurveNotes,
    canGenerateCurveNotes,
    curveNotesMessage,
    handleOrganizeNotes,
    notes,
    isOrganizingNotes,
    recheckChartIssues,
    chartIssues,
    shouldShowUndoneOperations,
    setShouldShowUndoneOperations,
    operationHistory,
    visibleOperationHistory,
    undoneOperationIds,
  } = props;
  const text = useTranslations();
  const [isFileTableOpen, setIsFileTableOpen] = useState(true);
  const [isAudioDragOver, setIsAudioDragOver] = useState(false);
  const [isIllustrationDragOver, setIsIllustrationDragOver] = useState(false);
  const getMetadataInputClassName = (field: MetadataField) => (
    `w-full p-2 text-sm bg-neutral-800 rounded border outline-none ${invalidMetadataFields[field] ? 'border-red-500 focus:border-red-400' : 'border-neutral-700 focus:border-indigo-500'}`
  );
  type SidebarMetadataField = 'songId' | 'songName' | 'songArtist' | 'difficulty';
  const sanitizeMetadataField = (field: SidebarMetadataField) => {
    setFormData({ ...formData, [field]: stripInputWhitespace(formData[field]) });
  };
  const commitValidatedMetadataField = (field: 'songId' | 'difficulty') => {
    sanitizeMetadataField(field);
    showMetadataFieldValidation(field);
  };
  const handleSidebarMetadataFieldKeyDown = (field: SidebarMetadataField, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;

    event.preventDefault();

    const sanitizedFormData = {
      ...formData,
      songId: stripInputWhitespace(formData.songId),
      songName: stripInputWhitespace(formData.songName),
      songArtist: stripInputWhitespace(formData.songArtist),
      difficulty: stripInputWhitespace(formData.difficulty),
      [field]: stripInputWhitespace(event.currentTarget.value),
    };

    setFormData(sanitizedFormData);

    if (field === 'songId' || field === 'difficulty') {
      showMetadataFieldValidation(field);
    }

    event.currentTarget.blur();
    void handleConfirm({ formDataOverride: sanitizedFormData, stayInEditInfo: true });
  };
  const applyAudioFile = (songFile: File | null) => {
    if (!songFile) return;

    const nextFormData = { ...formData, songFile };
    setFormData(nextFormData);
    showMetadataFieldValidation('songFile');
    void handleConfirm({ formDataOverride: nextFormData, stayInEditInfo: true });
  };
  const applyIllustrationFile = (songIllustration: File | null) => {
    if (!songIllustration) return;

    const nextFormData = { ...formData, songIllustration };
    setFormData(nextFormData);
    void handleConfirm({ formDataOverride: nextFormData, stayInEditInfo: true });
  };
  const handleSidebarAudioFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    applyAudioFile(event.target.files?.[0] || null);
  };
  const handleSidebarIllustrationFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    applyIllustrationFile(event.target.files?.[0] || null);
  };
  const handleAudioDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setIsAudioDragOver(false);
    const file = event.dataTransfer.files?.[0] || null;
    if (file && file.type.startsWith('audio/')) {
      applyAudioFile(file);
    }
  };
  const handleIllustrationDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setIsIllustrationDragOver(false);
    const file = event.dataTransfer.files?.[0] || null;
    if (file && file.type.startsWith('image/')) {
      applyIllustrationFile(file);
    }
  };

  return (
    <>
      {isLeftPanelContentVisible && activeLeftPanel === 'editInfo' && (
            <div className="p-4 flex flex-col h-full overflow-hidden min-h-0">
              <div className="flex items-center gap-2 mb-4 shrink-0">
                <button onClick={() => setActiveLeftPanel('main')} className="p-1 hover:bg-neutral-800 rounded text-neutral-400 hover:text-white transition-colors">
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div>
                  <div className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">{text.sidebar.editInfo}</div>
                </div>
              </div>
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                }}
                className="flex flex-col gap-3 overflow-y-auto flex-1 pr-1 pb-4"
              >
                <div className="rounded border border-yellow-500/40 bg-yellow-500/10 px-3 py-2 text-xs font-medium text-yellow-200">
                  {text.modal.requiredFieldNotice}
                </div>
                <div>
                  <label className="block text-xs text-neutral-400 mb-1">{text.modal.songIdRequired}</label>
                  <input
                    type="text"
                    value={formData.songId}
                    required
                    className={getMetadataInputClassName('songId')}
                    onBlur={() => commitValidatedMetadataField('songId')}
                    onKeyDown={(event) => handleSidebarMetadataFieldKeyDown('songId', event)}
                    onChange={(e) => setFormData({...formData, songId: e.target.value})}
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-400 mb-1">{text.modal.songName}</label>
                  <input type="text" value={formData.songName} className="w-full p-2 text-sm bg-neutral-800 rounded border border-neutral-700 focus:border-indigo-500 outline-none" onBlur={() => sanitizeMetadataField('songName')} onKeyDown={(event) => handleSidebarMetadataFieldKeyDown('songName', event)} onChange={(e) => setFormData({...formData, songName: e.target.value})} />
                </div>
                <div>
                  <label className="block text-xs text-neutral-400 mb-1">{text.modal.songArtist}</label>
                  <input type="text" value={formData.songArtist} className="w-full p-2 text-sm bg-neutral-800 rounded border border-neutral-700 focus:border-indigo-500 outline-none" onBlur={() => sanitizeMetadataField('songArtist')} onKeyDown={(event) => handleSidebarMetadataFieldKeyDown('songArtist', event)} onChange={(e) => setFormData({...formData, songArtist: e.target.value})} />
                </div>
                <div>
                  <label className="block text-xs text-neutral-400 mb-1">{text.modal.difficultyRequired}</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formData.difficulty}
                    required
                    className={getMetadataInputClassName('difficulty')}
                    onBlur={() => commitValidatedMetadataField('difficulty')}
                    onKeyDown={(event) => handleSidebarMetadataFieldKeyDown('difficulty', event)}
                    onChange={(e) => setFormData({...formData, difficulty: e.target.value})}
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-400 mb-1">{text.sidebar.audioFileRequired}</label>
                  <label
                    className={`flex flex-col items-center justify-center w-full h-12 border-2 border-dashed rounded cursor-pointer transition-colors ${
                      isAudioDragOver
                        ? 'border-indigo-400 bg-indigo-500/15'
                        : invalidMetadataFields.songFile
                          ? 'border-red-500 hover:border-indigo-500 hover:bg-neutral-800/50'
                          : 'border-neutral-700 hover:border-indigo-500 hover:bg-neutral-800/50'
                    }`}
                    tabIndex={0}
                    onBlur={() => showMetadataFieldValidation('songFile')}
                    onDragOver={(event) => {
                      event.preventDefault();
                      event.dataTransfer.dropEffect = 'copy';
                      if (!isAudioDragOver) setIsAudioDragOver(true);
                    }}
                    onDragLeave={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                        setIsAudioDragOver(false);
                      }
                    }}
                    onDrop={handleAudioDrop}
                  >
                    <p className="text-xs text-neutral-400 truncate w-full px-2 text-center">
                      {formData.songFile ? <span className="font-semibold text-indigo-400">{formData.songFile.name}</span> : <span>{text.sidebar.uploadAudio}</span>}
                    </p>
                    <input type="file" accept="audio/*" required className="hidden" onChange={handleSidebarAudioFileChange} />
                  </label>
                </div>
                <div>
                  <label className="block text-xs text-neutral-400 mb-1">{text.sidebar.illustration}</label>
                  <label
                    className={`group flex flex-col items-center justify-center w-full h-20 border-2 border-dashed rounded cursor-pointer transition-colors relative overflow-hidden ${
                      isIllustrationDragOver
                        ? 'border-indigo-400 bg-indigo-500/15'
                        : 'border-neutral-700 hover:border-indigo-500 hover:bg-neutral-800/50'
                    }`}
                    onDragOver={(event) => {
                      event.preventDefault();
                      event.dataTransfer.dropEffect = 'copy';
                      if (!isIllustrationDragOver) setIsIllustrationDragOver(true);
                    }}
                    onDragLeave={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                        setIsIllustrationDragOver(false);
                      }
                    }}
                    onDrop={handleIllustrationDrop}
                  >
                    {illustrationPreview && (
                      <>
                        <img src={illustrationPreview} alt={text.sidebar.previewImageAlt} className="absolute inset-0 w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-neutral-900/70 group-hover:bg-neutral-900/50 transition-colors" />
                      </>
                    )}
                    <p className="text-xs text-neutral-300 truncate w-full px-2 text-center relative z-10">
                      {formData.songIllustration ? <span className="font-semibold text-indigo-300">{formData.songIllustration.name}</span> : <span>{text.sidebar.uploadImage}</span>}
                    </p>
                    <input type="file" accept="image/*" className="hidden" onChange={handleSidebarIllustrationFileChange} />
                  </label>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => setIsFileTableOpen(prev => !prev)}
                    className="mb-2 flex w-full items-center justify-between rounded text-left transition-colors hover:text-white"
                    aria-expanded={isFileTableOpen}
                  >
                    <span className="flex items-center gap-1.5 text-xs text-neutral-400">
                      {isFileTableOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                      {text.sidebar.availableFiles}
                    </span>
                    <span className="text-[11px] text-neutral-500">{`${chartProjectFiles.length} files`}</span>
                  </button>
                  {isFileTableOpen && (
                    <div className="overflow-hidden rounded border border-neutral-800 bg-neutral-900/60">
                      {chartProjectFiles.map((file) => {
                        const { id, label, name, detail, Icon } = file;

                        return (
                        <div key={`${id}-${name}`} className="flex items-center gap-3 border-b border-neutral-800 px-3 py-2 last:border-b-0">
                          <button
                            type="button"
                            onClick={() => onPreviewProjectFile(file)}
                            className="flex min-w-0 flex-1 items-center gap-3 rounded text-left transition-colors hover:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          >
                            <Icon className="h-4 w-4 shrink-0 text-neutral-500" />
                            <span className="min-w-0 flex-1">
                              <span className="block text-xs font-medium text-neutral-300">{label}</span>
                              <span className="block truncate text-xs text-neutral-500" title={name}>{name}</span>
                            </span>
                          </button>
                          <div className="shrink-0 text-[11px] text-neutral-500">
                            {detail || (id === 'chart' && isChartProjectFilesPending ? text.sidebar.projectFilesUpdating : '')}
                          </div>
                        </div>
                        );
                      })}
                      </div>
                  )}
                </div>
              </form>
            </div>
          )}
    </>
  );
}




