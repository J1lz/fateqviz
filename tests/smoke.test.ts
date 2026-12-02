import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { expect, it } from 'vitest'
import { APP_NAME } from '../src/shared/appName'

// Needs a prior `electron-vite build` (npm test does it). Real Electron, real window.
// Always with FATEQVIZ_DATA_DIR in a temp folder: the real %APPDATA% folder is never touched.
function launch(dataDir: string, phase: string, extraEnv: Record<string, string> = {}) {
  const electronPath = createRequire(import.meta.url)('electron') as unknown as string
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    ...extraEnv,
    FATEQVIZ_SMOKE: '1',
    FATEQVIZ_DATA_DIR: dataDir,
    FATEQVIZ_SMOKE_PHASE: phase
  }
  delete env.ELECTRON_RUN_AS_NODE
  const r = spawnSync(electronPath, ['.'], { env, encoding: 'utf8', timeout: 100000 })
  expect(r.status, r.stderr || r.stdout).toBe(0)
  const line = r.stdout.split(/\r?\n/).find((l) => l.startsWith('SMOKE '))
  expect(line).toBeDefined()
  return JSON.parse(line!.slice(6))
}

const dialogOk = (d: { role: string; modal: string; label: string }, title: string) => {
  expect(d.role).toBe('dialog')
  expect(d.modal).toBe('true')
  expect(d.label).toBe(title)
}

it('launch 1: window, fonts, network, CRUD, study, import/export/backup; launch 2: persistence/delete; launch 3: clean restore', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'fateqviz-smoke-'))
  const dataDir3 = mkdtempSync(join(tmpdir(), 'fateqviz-smoke-restore-'))
  try {
  const a = launch(dataDir, '1')

  // window and shell: app name in the window title and title bar, localized home heading
  expect(a.crash).toBeUndefined()
  expect(a.title).toBe(APP_NAME)
  expect(a.titlebarText).toContain(APP_NAME)
  expect(a.heading).toBe(a.expectedHeading)
  expect(a.logo).toBe(true)
  expect(a.failedLoads).toBe(0)
  expect(a.frameless).toBe(true)
  expect(a.testids).toEqual([true, true, true])
  expect(a.regions.bar).toBe('drag')
  expect(a.regions.buttons).toEqual(['no-drag', 'no-drag', 'no-drag'])
  expect(a.noPageScroll).toBe(true)
  expect(a.userData).toBe(dataDir)
  expect(a.fonts).toHaveLength(4)
  for (const f of a.fonts) {
    expect(f.n, f.f).toBeGreaterThan(0)
    expect(f.ok, f.f).toBe(true)
  }
  expect(a.buttons).toEqual({ max1: true, icon1: true, max2: true, icon2: true, min: true })
  expect(a.blockedBeforeProbes).toEqual([])
  expect(a.pageFetchRejected).toBe(true)
  expect(a.pageImageBlocked).toBe(true)
  expect(a.windowOpenDenied).toBe(true)
  expect(a.blocked).toContain('https://example.com/probe')
  expect(a.blocked.every((u: string) => u === 'https://example.com/probe' || u === 'https://example.com/pixel.png')).toBe(true)

  // scenario A
  const s = a.scenario
  expect(s.emptyShown).toBe(true)
  expect(s.emptyImportBtnVisible).toBe(true)
  expect(s.homeTabs).toContain('btn-stats')
  expect(s.homeTabs).toContain('btn-backup')
  expect(s.homeTabs).toContain('btn-import')
  expect(s.homeTabs).toContain('btn-settings')
  expect(s.homeTabs).toContain('btn-new-set')
  expect(s.homeTabs).toContain('btn-empty-new')
  expect(s.homeTabs).toContain('btn-empty-import')
  expect(s.dialogOpened).toBe(true)
  dialogOk(s.dialogAttrs, s.dialogAttrs.label)
  expect(s.focusInDialog).toBe(true)
  expect(s.focusTrapped).toBe(true)
  expect(s.escapeClosed).toBe(true)
  expect(s.focusReturned).toBe(true)
  expect(s.emptyTitleError).toBe(true)
  expect(s.emptyTitleErrorIcon).toBe(true)
  expect(s.editorOpened).toBe(true)
  expect(s.editorHeading).toBe('Smoke set')
  expect(s.studyDisabledEmpty).toBe(true)
  expect(s.learnDisabledEmpty).toBe(true)
  expect(s.testDisabledEmpty).toBe(true)
  expect(s.reviewDisabledEmpty).toBe(true)
  expect(s.matchDisabledEmpty).toBe(true)
  expect(s.matchDisabledOneCard).toBe(true)
  expect(s.matchEnabledTwoCards).toBe(true)
  expect(s.statsEnabledEmpty).toBe(true)
  expect(s.exportDisabledEmpty).toBe(true)
  expect(s.editorEmptyShown).toBe(true)
  expect(s.afterAdd).toEqual(['T1', 'T2', 'T3', 'T4', 'T5'])
  expect(s.addRefocused).toBe(true)
  expect(s.addCleared).toBe(true)
  expect(s.addEmptyError).toBe(true)
  expect(s.namesOk).toBe(true)
  expect(s.upDisabledFirst).toBe(true)
  expect(s.downDisabledLast).toBe(true)
  for (const id of ['btn-study', 'btn-learn', 'btn-test', 'btn-review-set', 'btn-match', 'btn-set-stats', 'btn-export-set', 'btn-delete-set', 'set-title-input', 'set-desc-input', 'set-folder-select', 'card-term', 'card-add-image', 'card-delete', 'add-term', 'add-submit']) expect(s.editorTabs, id).toContain(id)
  expect(s.editorNoHorizOverflowMin).toBe(true)
  expect(s.editStored).toBe(true)
  expect(s.emptyCardError).toBe(true)
  expect(s.emptyCardRestored).toBe(true)
  expect(s.afterDelete).toBe(true)
  expect(s.afterMoves).toBe(true)
  expect(s.imageThumbLoaded).toBe(true)
  expect(s.imageDbFilenameOk).toBe(true)
  expect(s.imageCopiedToMediaDir).toBe(true)
  expect(s.imageNamesOk).toBe(true)
  expect(s.editorImageTabs).toContain('card-replace-image')
  expect(s.editorImageTabs).toContain('card-remove-image')
  expect(s.editorImageNoHorizOverflowMin).toBe(true)
  expect(s.studyEnabled).toBe(true)
  expect(s.studyOpened).toBe(true)
  expect(s.motionNormal).toEqual({
    reducedMatch: false,
    durFlip: '450ms',
    durTransition: '220ms',
    durCorrect: '280ms',
    durWrong: '360ms',
    durFast: '120ms',
    durSlide: '260ms',
    durStagger: '40ms',
    rotatorTransition: '0.45s',
    cardTransition: '0.12s'
  })
  expect(s.studyHeading).toBe(s.expectedStudyHeading)
  expect(s.studyProgressInitial).toBe('1 / 4')
  expect(s.studyFrontSide).toBe('front')
  expect(s.studyFrontText).toBe('T3 edited')
  expect(s.studyFrontBadge).toBe(s.expectedFrontBadge)
  expect(s.studyNoBackHeaderOnFront).toBe(true)
  expect(s.studyNoImageOnTermFront).toBe(true)
  expect(s.studyPrevDisabledAtStart).toBe(true)
  expect(s.studyNextEnabledAtStart).toBe(true)
  expect(s.studySpeakEnabled).toBe(true)
  expect(s.studyTabs).toContain('btn-speak')
  expect(s.studySpeakDidNotFlipCard).toBe(true)
  expect(
    (s.studySpeakEnResult.spoken.length === 1 && s.studySpeakEnResult.spoken[0].lang === 'en-US') ||
      (s.studySpeakEnResult.notice && s.studySpeakEnResult.noticeIcon)
  ).toBe(true)
  expect(s.studyFlippedWithSpace).toBe(true)
  expect(s.studyBackText).toBe('D3')
  expect(s.studyBackFrontTitle).toBe('T3 edited')
  expect(s.studyBackBadge).toBe(s.expectedBackBadge)
  expect(s.studyBackImageLoaded).toBe(true)
  expect(s.studyBackImageFitsMinSize).toBe(true)
  expect(s.studyMovedNext).toBe(true)
  expect(s.studyNextResetFront).toBe(true)
  expect(s.studyPrevEnabledSecond).toBe(true)
  expect(s.studyMovedPrev).toBe(true)
  expect(s.studyPrevBackAtFirst).toBe(true)
  expect(s.studyDefFirstPressed).toBe(true)
  expect(s.studyDefFirstFront).toBe(true)
  expect(s.studyDefFirstFrontImageLoaded).toBe(true)
  expect(s.studyDefFirstBack).toBe(true)
  expect(s.studyDefFirstBackNoImage).toBe(true)
  expect(s.studyTermFirstRestored).toBe(true)
  expect(s.studyStarredPressed).toBe(true)
  expect(s.studyCardStayedFrontOnButtonKey).toBe(true)
  expect(s.studyShufflePressed).toBe(true)
  expect(s.studyShuffledValid).toBe(true)
  expect(s.studyUnshuffledOrder).toBe(true)
  expect(s.motionReduced).toEqual({
    reducedMatch: true,
    durFlip: '0ms',
    durTransition: '0ms',
    durCorrect: '0ms',
    durWrong: '0ms',
    durFast: '0ms',
    durSlide: '0ms',
    durStagger: '0ms',
    rotatorTransition: '0s',
    cardTransition: '0s'
  })
  expect(s.reducedFlipBack).toBe(true)
  expect(s.reducedFlipFront).toBe(true)
  expect(s.motionRestored).toBe(true)
  expect(s.studyFitsMinSize).toBe(true)
  expect(s.studyEscapeReturned).toBe(true)
  expect(s.studyBackBtnReturned).toBe(true)
  expect(
    (s.studySpeakRuNativeResult.spoken.length === 1 && s.studySpeakRuNativeResult.spoken[0].lang === 'ru-RU') ||
      (s.studySpeakRuNativeResult.notice && s.studySpeakRuNativeResult.noticeIcon)
  ).toBe(true)
  expect(s.studyTtsMissingNoticeShown).toBe(true)
  expect(s.studyTtsMissingNoticeText).toBe(s.expectedTtsMissingRuNotice)
  expect(s.studyTtsMissingNoticeIcon).toBe(true)
  expect(s.studyTtsNoticeClearedOnFlip).toBe(true)
  expect(s.studySpeakEnWithMockVoice).toEqual([{ text: 'Hello world', lang: 'en-US' }])
  expect(s.learnEnabled).toBe(true)
  expect(s.learnOpened).toBe(true)
  expect(s.learnHeading).toBe(s.expectedLearnHeading)
  expect(s.learnInitialBar).toEqual({ min: '0', max: '4', now: '0' })
  expect(s.learnMcqFitsMinSize).toBe(true)
  expect(s.learnWrongBadge).toBe(true)
  expect(s.learnWrongBadgeIcon).toBe(true)
  expect(s.learnWrongExpected).toBe(s.learnExpectedFirst)
  expect(s.learnOptionsDisabledAfterPick).toBe(true)
  expect(s.learnOptionIcons).toEqual({ correct: true, wrong: true })
  expect(s.learnWrongNotImmediate).toBe(true)
  expect(s.learnReturnedWrongCard).toBe(true)
  expect(s.learnMixedCaseCorrect).toBe(true)
  expect(s.learnMixedCaseIcon).toBe(true)
  expect(s.learnFinished).toBe(true)
  expect(s.learnStats).toEqual({ mastered: '4', correct: '8', wrong: '1', accuracy: '89%' })
  expect(s.learnFinalBarNow).toBe('4')
  expect(s.learnFinishFitsMinSize).toBe(true)
  expect(s.learnReturnedToEditor).toBe(true)
  expect(s.testEnabled).toBe(true)
  expect(s.testOpened).toBe(true)
  expect(s.testHeading).toBe(s.expectedTestHeading)
  expect(s.testConfigError).toBe(true)
  expect(s.testConfigErrorIcon).toBe(true)
  expect(s.testQuestionsShown).toBe(true)
  expect(s.testNoHorizOverflowMin).toBe(true)
  expect(s.testResultsShown).toBe(true)
  expect(s.testScore).toBe('3 / 4')
  expect(s.testPercent).toBe('75%')
  expect(s.testWrongCount).toBe(1)
  expect(s.testWrongListsMissed).toBe(true)
  expect(s.testAnswerIcons).toEqual({ correct: true, wrong: true })
  expect(s.testMatchScore).toBe('4 / 4')
  expect(s.testMatchPercent).toBe('100%')
  expect(s.testReturnedToEditor).toBe(true)
  expect(s.matchEnabled).toBe(true)
  expect(s.matchOpened).toBe(true)
  expect(s.matchHeading).toBe(s.expectedMatchHeading)
  expect(s.matchTileCount).toBe(8)
  expect(s.matchInitialBestAttr).toBe('')
  expect(s.matchFitsMinSize).toBe(true)
  expect(s.matchWrongCheck).toEqual({
    wrongCount: 2,
    wrongIcons: true,
    penaltyShown: true,
    penaltyIcon: true
  })
  expect(s.matchWrongReset).toBe(true)
  expect(s.matchFinished).toBe(true)
  expect(s.matchFinalTime.length).toBeGreaterThan(0)
  expect(s.matchFinishBest.length).toBeGreaterThan(0)
  expect(s.matchMismatches).toBe('1')
  expect(s.matchNewBestShown).toBe(true)
  expect(s.matchNewBestIcon).toBe(true)
  expect(Number(s.matchBestMsAfter)).toBeGreaterThan(0)
  expect(s.matchDbCount).toBe(1)
  expect(s.matchDbScore).toBe(Number(s.matchBestMsAfter))
  expect(s.matchAgainStarted).toBe(true)
  expect(s.matchAgainIdleCount).toBe(8)
  expect(s.matchEscapeReturned).toBe(true)
  expect(s.exportEnabled).toBe(true)
  expect(s.exportDialogOpened).toBe(true)
  expect(s.exportDialogNoOverflowMin).toBe(true)
  expect(s.exportCsvSuccess).toBe(true)
  expect(s.exportCsvIcon).toBe(true)
  expect(s.exportCsvExists).toBe(true)
  expect(s.exportJsonSuccess).toBe(true)
  expect(s.exportJsonIcon).toBe(true)
  expect(s.exportJsonExists).toBe(true)
  expect(s.exportDialogClosed).toBe(true)
  expect(s.tile).toEqual(s.expectedTile)
  expect(s.folderDialogOpened).toBe(true)
  expect(s.folderEmptyError).toBe(true)
  expect(s.folderEmptyErrorIcon).toBe(true)
  expect(s.newFolderSelected).toBe(true)
  expect(s.newFolderEmpty).toBe(true)
  expect(s.createdInFolder).toBe(true)
  expect(s.folderStaySelected).toBe(true)
  expect(s.allShowsThree).toEqual(['Folder set', 'Second set', 'Smoke set'])
  expect(s.movedInDb).toBe(true)
  expect(s.keptAllFilter).toBe(true)
  expect(s.pillsAfterMove).toEqual({
    all: '3',
    unsorted: '1',
    folders: [{ name: 'Работа', count: '2', pressed: 'false' }]
  })
  expect(s.unsortedTitles).toEqual(['Smoke set'])
  expect(s.folderTitles).toEqual(['Folder set', 'Second set'])
  expect(s.renamePrefilled).toBe(true)
  expect(s.duplicateFolderError).toBe(true)
  expect(s.renamedHeading).toBe(true)
  for (const id of ['btn-rename-folder', 'btn-delete-folder', 'btn-review-due', 'btn-stats', 'btn-backup', 'btn-import', 'btn-settings', 'btn-new-set', 'pill-all', 'pill-unsorted', 'pill-folder', 'btn-new-folder', 'deck']) {
    expect(s.folderHomeTabs, id).toContain(id)
  }
  expect(s.noHorizOverflow).toBe(true)
  expect(s.importOpenedFromFolder).toBe(true)
  expect(s.importFolderPrefilled).toBe(true)
  expect(s.importEscapeReturned).toBe(true)
  expect(s.importOpened).toBe(true)
  expect(s.importHeading).toBe(s.expectedImportHeading)
  expect(s.importRightsNoticeOk).toBe(true)
  expect(s.importNoHorizOverflowMin).toBe(true)
  expect(s.importEmptyError).toBe(true)
  expect(s.importEmptyErrorIcon).toBe(true)
  expect(s.importCsvRows).toEqual([
    { term: 'Alpha, one', def: 'Beta, two' },
    { term: 'Say "hi"', def: 'Привет, мир' }
  ])
  expect(s.importCsvCounts).toEqual({ valid: '2', bad: '0' })
  expect(s.importTitlePrefilled).toBe(true)
  expect(s.importFileName).toBe('imported-20.txt')
  expect(s.importAutoDetectedTab).toBe(true)
  expect(s.importFileCounts).toEqual({ valid: '20', bad: '2', rows: 20, badItems: 2, badIcons: true })
  expect(s.importCreatedEditor).toBe(true)
  expect(s.importEditorHeading).toBe('imported-20')
  expect(s.importEditorCardRows).toBe(20)
  expect(s.importDbCardCount).toBe(20)
  expect(s.reimportCsvCommaAuto).toBe(true)
  expect(s.reimportCsvCards).toEqual([
    { term: 'T3 edited', definition: 'D3' },
    { term: 'T1', definition: 'D1' },
    { term: 'T5', definition: 'D5' },
    { term: 'T4', definition: 'D4' }
  ])
  expect(s.reimportJsonBadge).toBe(true)
  expect(s.reimportJsonTitlePrefilled).toBe('Smoke set')
  expect(s.reimportJsonDescPrefilled).toBe('for the smoke test')
  expect(s.reimportJsonStarCount).toBe(1)
  expect(s.reimportJsonCards).toEqual([
    { term: 'T3 edited', definition: 'D3', starred: 1 },
    { term: 'T1', definition: 'D1', starred: 0 },
    { term: 'T5', definition: 'D5', starred: 0 },
    { term: 'T4', definition: 'D4', starred: 0 }
  ])
  expect(s.backupDialogOpened).toBe(true)
  expect(s.backupDialogNoOverflowMin).toBe(true)
  expect(s.backupCreateSuccess).toBe(true)
  expect(s.backupCreateIcon).toBe(true)
  expect(s.backupZipExists).toBe(true)
  expect(s.backupDialogClosed).toBe(true)
  expect(s.reviewDueBefore).toBeGreaterThanOrEqual(5)
  expect(s.reviewHomeBtnEnabled).toBe(true)
  expect(s.reviewOpened).toBe(true)
  expect(s.reviewHeading).toBe(s.expectedReviewHeading)
  expect(s.reviewFrontFitsMin).toBe(true)
  expect(s.reviewRevealedWithSpace).toBe(true)
  expect(s.reviewIntervals).toHaveLength(4)
  expect(s.reviewIntervals.every((x: string) => x.length > 0)).toBe(true)
  expect(new Set(s.reviewIntervals).size).toBe(4)
  expect(s.reviewRatingIconsOk).toBe(true)
  expect(s.reviewBackFitsMin).toBe(true)
  expect(s.reviewedCardCount).toBe(5)
  expect(s.reviewDuesStrictlyIncreasing).toBe(true)
  expect(s.reviewLogCount).toBe(5)
  expect(s.reviewLogRatings).toEqual([1, 2, 3, 4, 3])
  expect(s.reviewLogCorrect).toEqual([0, 1, 1, 1, 1])
  expect(s.reviewDueDroppedBy5).toBe(true)
  expect(s.smokeSetDueCountZero).toBe(true)
  expect(s.smokeSetReviewEnabledAtZero).toBe(true)
  expect(s.reviewCaughtUpShown).toBe(true)
  expect(s.reviewAheadLoaded).toBe(true)
  expect(s.statsDbLearnLogs).toBe(9)
  expect(s.statsDbTestLogs).toBe(8)
  expect(s.statsDbReviewLogs).toBe(5)
  expect(s.statsOpened).toBe(true)
  expect(s.statsHeading).toBe(s.expectedStatsHeading)
  expect(s.statsMatchesDb).toBe(true)
  expect(s.statsStatesSumMatchesCards).toBe(true)
  expect(s.statsTodayBarMatches).toBe(true)
  expect(s.statsSmokeMasteryMatches).toBe(true)
  expect(s.statsCardHistoryLoaded).toBe(true)
  expect(s.statsCardHistoryCount).toBe(4)
  expect(s.statsCardHistoryIconsOk).toBe(true)
  expect(s.statsNoHorizOverflowMin).toBe(true)
  expect(s.statsTabs).toContain('btn-set-history')
  expect(s.statsEscapeReturnedHome).toBe(true)
  expect(s.statsOpenedFromEditor).toBe(true)
  expect(s.statsEditorPreselected).toBe(true)
  expect(s.statsBackReturnedEditor).toBe(true)
  expect(s.settingsOpened).toBe(true)
  expect(s.settingsNoHorizOverflowMin).toBe(true)
  for (const id of [
    'settings-theme-light',
    'settings-theme-dark',
    'settings-lang-en',
    'settings-lang-ru',
    'settings-default-shuffle',
    'settings-reduced-motion',
    'settings-tts-voice',
    'btn-settings-tts-test'
  ]) {
    expect(s.settingsTabs, id).toContain(id)
  }
  expect(s.settingsEnLiveOk).toBe(true)
  expect(s.settingsEscapeReturnedHome).toBe(true)
  expect(s.settingsRuLiveOk).toBe(true)
  expect(s.settingsDarkThemeOk).toBe(true)
  expect(s.settingsReducedMotionOk).toBe(true)
  expect(s.settingsDefaultShuffleChecked).toBe(true)
  expect(s.settingsTtsTestVoiceUri).toBe('smoke-ru-voice')
  expect(s.settingsDbMap).toEqual({
    defaultShuffle: '1',
    language: 'ru',
    reducedMotion: '1',
    theme: 'dark',
    ttsVoiceUri: 'smoke-ru-voice'
  })
  expect(s.settingsFlashcardsDefaultShuffle).toBe(true)
  expect(s.settingsFlashcardsTtsVoiceUri).toBe('smoke-ru-voice')
  expect(s.ankiBadgeOk).toBe(true)
  expect(s.ankiControlsShown).toBe(true)
  expect(s.ankiTitlePrefilled).toBe(true)
  expect(s.ankiSepPillsDisabled).toBe(true)
  expect(s.ankiAutoColumns).toEqual({ term: '2', def: '3' })
  expect(s.ankiPreviewRows).toEqual([
    { term: 'Mitosis', def: 'Cell division\nproducing two & identical cells' },
    { term: 'Osmosis\n(water)', def: 'Diffusion across\na "semi-permeable" membrane' },
    { term: 'ATP', def: 'Energy currency' }
  ])
  expect(s.ankiBadCount).toBe(1)
  expect(s.ankiBadIcon).toBe(true)
  expect(s.ankiRemapExtraCounts).toEqual({ valid: '4', bad: '0' })
  expect(s.ankiRemapExtraDefs).toEqual(['Note 1', 'Note 2', 'Note 3', 'Note 4'])
  expect(s.ankiSameColError).toBe(true)
  expect(s.ankiSameColIcon).toBe(true)
  expect(s.ankiSameColSubmitDisabled).toBe(true)
  expect(s.ankiRestoredBackOk).toBe(true)
  expect(s.ankiTabs).toContain('import-anki-term-col')
  expect(s.ankiTabs).toContain('import-anki-def-col')
  expect(s.ankiNoHorizOverflowMin).toBe(true)
  expect(s.ankiEditorOpened).toBe(true)
  expect(s.ankiEditorHeading).toBe('anki-biology')
  expect(s.ankiEditorCardCount).toBe(3)
  expect(s.ankiDbCards).toEqual([
    { term: 'Mitosis', definition: 'Cell division\nproducing two & identical cells' },
    { term: 'Osmosis\n(water)', definition: 'Diffusion across\na "semi-permeable" membrane' },
    { term: 'ATP', definition: 'Energy currency' }
  ])
  expect(s.aiPromptBtnVisible).toBe(true)
  expect(s.aiPromptBtnSizeOk).toBe(true)
  expect(s.aiPromptTabs).toContain('btn-copy-ai-prompt')
  expect(s.aiPromptCopiedVisible).toBe(true)
  expect(s.aiPromptCopiedIcon).toBe(true)
  expect(s.aiPromptClipboardMatch).toBe(true)
  expect(s.aiJsonBadgeVisible).toBe(true)
  expect(s.aiTitleAutofilled).toBe('AI JSON Smoke')
  expect(s.aiDescAutofilled).toBe('Сгенерировано нейросетью')
  expect(s.aiPreviewCounts).toEqual({
    valid: '3',
    bad: '1',
    stars: 1,
    badIcon: true,
    badLabel: 'Карточка 2',
    badReason: 'Пустое определение'
  })
  expect(s.aiNoHorizOverflowMin).toBe(true)
  expect(s.aiEditorOpened).toBe(true)
  expect(s.aiEditorHeading).toBe('AI JSON Smoke')
  expect(s.aiEditorCardCount).toBe(3)
  expect(s.aiDbCards).toEqual([
    { term: 'Albedo', definition: 'Доля отраженного света', starred: 1 },
    { term: 'Aphelion', definition: 'Самая дальняя точка орбиты', starred: 0 },
    { term: 'Perihelion', definition: 'Ближайшая точка орбиты', starred: 0 }
  ])
  expect(s.contextMenuPreventedDefault).toBe(true)
  expect(s.contextMenuOpened).toBe(true)
  expect(s.contextMenuAttrs).toEqual({
    role: 'menu',
    inViewport: true,
    noHorizOverflow: true,
    deleteRole: 'menuitem',
    deleteType: 'button',
    deleteIcon: true,
    deleteText: 'Удалить'
  })
  expect(s.contextMenuEscapeClosed).toBe(true)
  expect(s.contextMenuEscapeFocusReturned).toBe(true)
  expect(s.contextMenuClosedOnDeleteClick).toBe(true)
  expect(s.contextMenuConfirmOpened).toBe(true)
  expect(s.contextMenuConfirmBodyOk).toBe(true)
  expect(s.contextMenuCancelClosed).toBe(true)
  expect(s.contextMenuCancelKeptDeck).toBe(true)
  expect(s.contextMenuCancelFocusReturned).toBe(true)
  expect(s.contextMenuDeleteDialogClosed).toBe(true)
  expect(s.contextMenuDeletedDeckCount).toBe(true)
  expect(s.contextMenuDeletedInDb).toBe(true)
  expect(s.emptyUnsortedHintOk).toBe(true)
  expect(s.stage15Audit).toHaveLength(10)
  expect(s.stage15Audit.map((x: { view: string }) => x.view)).toEqual([
    'home',
    'review',
    'import',
    'stats',
    'settings',
    'editor',
    'flashcards',
    'learn',
    'test',
    'match'
  ])
  for (const entry of s.stage15Audit) {
    expect(entry, entry.view).toEqual({
      view: entry.view,
      buttonsOk: true,
      tabAdvanced: true,
      noHorizOverflow: true
    })
  }

  // Stage A3: mobile viewport layout checks (360x800 portrait and 800x360 landscape via CDP)
  expect(s.mobilePortrait.home.width).toBe(360)
  expect(s.mobilePortrait.home.height).toBe(800)
  expect(s.mobilePortrait.home.noHorizOverflow).toBe(true)
  expect(s.mobilePortrait.home.minBtnHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobilePortrait.home.minPillHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobilePortrait.home.deckCount).toBe(5)
  expect(s.mobilePortrait.home.twoColGrid).toBe(true)
  expect(s.mobilePortrait.home.deckLabelsFlatPaper).toBe(true)
  expect(s.mobilePortrait.newSetDialog.inViewport).toBe(true)
  expect(s.mobilePortrait.newSetDialog.noHorizOverflow).toBe(true)
  expect(s.mobilePortrait.newSetDialog.minControlHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobilePortrait.editor.noHorizOverflow).toBe(true)
  expect(s.mobilePortrait.editor.minBtnHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobilePortrait.editor.minIconWidth).toBeGreaterThanOrEqual(44)
  expect(s.mobilePortrait.editor.minIconHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobilePortrait.editor.cardRowStacked).toBe(true)
  expect(s.mobilePortrait.editor.addFormStacked).toBe(true)
  expect(s.mobilePortrait.editor.inputsFlatPaper).toBe(true)
  expect(s.mobilePortrait.confirmDialog.inViewport).toBe(true)
  expect(s.mobilePortrait.confirmDialog.noHorizOverflow).toBe(true)
  expect(s.mobilePortrait.confirmDialog.minBtnHeight).toBeGreaterThanOrEqual(44)

  // Stage A4: mobile portrait checks across all 5 study modes, Stats, and Settings (360x800)
  expect(s.mobilePortrait.flashcards.noHorizOverflow).toBe(true)
  expect(s.mobilePortrait.flashcards.cardFitsViewport).toBe(true)
  expect(s.mobilePortrait.flashcards.cardHeight).toBeGreaterThanOrEqual(160)
  expect(s.mobilePortrait.flashcards.minControlHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobilePortrait.flashcards.bodyFlatPaper).toBe(true)
  expect(s.mobilePortrait.flashcardsSwipe).toEqual({
    leftMovedNextNoFlip: true,
    rightMovedPrevNoFlip: true
  })
  expect(s.mobilePortrait.learn.noHorizOverflow).toBe(true)
  expect(s.mobilePortrait.learn.oneColOptions).toBe(true)
  expect(s.mobilePortrait.learn.minOptHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobilePortrait.learn.flatPaper).toBe(true)
  expect(s.mobilePortrait.test.configNoHorizOverflow).toBe(true)
  expect(s.mobilePortrait.test.minConfigControlHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobilePortrait.test.configFlatPaper).toBe(true)
  expect(s.mobilePortrait.test.activeNoHorizOverflow).toBe(true)
  expect(s.mobilePortrait.test.hasBars).toBe(true)
  expect(s.mobilePortrait.test.hasMatchSelects).toBe(true)
  expect(s.mobilePortrait.test.minBarHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobilePortrait.test.minSelectHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobilePortrait.test.matchRowStacked).toBe(true)
  expect(s.mobilePortrait.test.activeFlatPaper).toBe(true)
  expect(s.mobilePortrait.review.frontNoHorizOverflow).toBe(true)
  expect(s.mobilePortrait.review.noHorizOverflow).toBe(true)
  expect(s.mobilePortrait.review.twoColRatings).toBe(true)
  expect(s.mobilePortrait.review.minRateBtnHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobilePortrait.review.flatPaper).toBe(true)
  expect(s.mobilePortrait.match.noHorizOverflow).toBe(true)
  expect(s.mobilePortrait.match.cols).toBe(2)
  expect(s.mobilePortrait.match.tileCount).toBe(8)
  expect(s.mobilePortrait.match.minTileHeight).toBeGreaterThanOrEqual(64)
  expect(s.mobilePortrait.match.tilesFlatPaper).toBe(true)
  expect(s.mobilePortrait.stats.noHorizOverflow).toBe(true)
  expect(s.mobilePortrait.stats.hasChart).toBe(true)
  expect(s.mobilePortrait.stats.cardRowCount).toBe(4)
  expect(s.mobilePortrait.stats.minToggleHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobilePortrait.stats.flatPaper).toBe(true)
  expect(s.mobilePortrait.settings.noHorizOverflow).toBe(true)
  expect(s.mobilePortrait.settings.minSwitchHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobilePortrait.settings.minPillHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobilePortrait.settings.selectHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobilePortrait.settings.flatPaper).toBe(true)

  // Stage A6: mobile portrait checks for ImportPage and BackupDialog (360x800)
  expect(s.mobilePortrait.importPage.noHorizOverflow).toBe(true)
  expect(s.mobilePortrait.importPage.minControlHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobilePortrait.importPage.flatPaper).toBe(true)
  expect(s.mobilePortrait.backupDialog.inViewport).toBe(true)
  expect(s.mobilePortrait.backupDialog.noHorizOverflow).toBe(true)
  expect(s.mobilePortrait.backupDialog.minBtnHeight).toBeGreaterThanOrEqual(44)

  expect(s.mobileLandscape.home.width).toBe(800)
  expect(s.mobileLandscape.home.height).toBe(360)
  expect(s.mobileLandscape.home.noHorizOverflow).toBe(true)
  expect(s.mobileLandscape.home.minBtnHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobileLandscape.home.minPillHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobileLandscape.home.deckCount).toBe(5)
  expect(s.mobileLandscape.home.deckLabelsFlatPaper).toBe(true)
  expect(s.mobileLandscape.newSetDialog.inViewport).toBe(true)
  expect(s.mobileLandscape.newSetDialog.noHorizOverflow).toBe(true)
  expect(s.mobileLandscape.newSetDialog.minControlHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobileLandscape.editor.noHorizOverflow).toBe(true)
  expect(s.mobileLandscape.editor.minBtnHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobileLandscape.editor.minIconWidth).toBeGreaterThanOrEqual(44)
  expect(s.mobileLandscape.editor.minIconHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobileLandscape.editor.inputsFlatPaper).toBe(true)
  expect(s.mobileLandscape.confirmDialog.inViewport).toBe(true)
  expect(s.mobileLandscape.confirmDialog.noHorizOverflow).toBe(true)
  expect(s.mobileLandscape.confirmDialog.minBtnHeight).toBeGreaterThanOrEqual(44)

  // Stage A4: mobile landscape checks for Flashcards and Match (800x360)
  expect(s.mobileLandscape.flashcards.noHorizOverflow).toBe(true)
  expect(s.mobileLandscape.flashcards.cardFitsViewport).toBe(true)
  expect(s.mobileLandscape.flashcards.cardHeight).toBeGreaterThanOrEqual(160)
  expect(s.mobileLandscape.flashcards.minControlHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobileLandscape.flashcards.bodyFlatPaper).toBe(true)
  expect(s.mobileLandscape.match.noHorizOverflow).toBe(true)
  expect(s.mobileLandscape.match.cols).toBe(4)
  expect(s.mobileLandscape.match.tileCount).toBe(8)
  expect(s.mobileLandscape.match.minTileHeight).toBeGreaterThanOrEqual(44)
  expect(s.mobileLandscape.match.tilesFlatPaper).toBe(true)

  // Copy backup created in launch 1 into a brand-new clean temp folder for launch 3
  copyFileSync(join(dataDir, 'smoke-export', 'smoke-backup.zip'), join(dataDir3, 'restore-input.zip'))

  // launch 2: new process, same folder
  const b = launch(dataDir, '2')
  const n = b.scenario
  expect(b.crash).toBeUndefined()
  expect(n.persistedThemeDark).toBe(true)
  expect(n.persistedLangRu).toBe(true)
  expect(n.persistedReducedMotion).toBe(true)
  expect(n.persistedSettingsControls).toEqual({
    darkPressed: true,
    ruPressed: true,
    shuffleChecked: true,
    motionChecked: true,
    ttsVoice: 'smoke-ru-voice'
  })
  expect(n.persistedDueCount).toBe(s.reviewDueAfter)
  expect(n.ankiPersisted).toBe(true)
  expect(n.persistedStatsOpened).toBe(true)
  expect(n.persistedStatsReviews).toBe(s.statsExpectedReviews)
  expect(n.persistedStatsMastery).toBe(s.statsExpectedMastery)
  expect(n.importedPersisted).toBe(true)
  expect(n.persistedPills).toEqual({
    all: '3',
    unsorted: '1',
    folders: [{ name: 'Работа 2026', count: '2', pressed: 'false' }]
  })
  expect(n.persistedFolderHeading).toBe('Работа 2026')
  expect(n.persistedFolderTitles).toEqual(['Folder set', 'Second set'])
  expect(n.folderConfirmOpened).toBe(true)
  expect(n.folderConfirmBody).toBe(n.expectedFolderConfirmBody)
  expect(n.folderCancelClosed).toBe(true)
  expect(n.folderStillThere).toBe(true)
  expect(n.selectedAllAfterFolderDelete).toBe(true)
  expect(n.foldersLeft).toBe(0)
  expect(n.allTitlesAfterFolderDelete).toEqual(['Folder set', 'Second set', 'Smoke set'])
  expect(n.unsortedTitlesAfterFolderDelete).toEqual(['Folder set', 'Second set', 'Smoke set'])
  expect(n.tile).toEqual(n.expectedTile)
  expect(n.homeTabs).toContain('deck')
  expect(n.homeTabs).toContain('btn-stats')
  expect(n.homeTabs).toContain('btn-backup')
  expect(n.homeTabs).toContain('btn-import')
  expect(n.homeTabs).toContain('btn-settings')
  expect(n.homeTabs).toContain('btn-new-set')
  expect(n.editorOpened).toBe(true)
  expect(n.terms).toEqual(['T3 edited', 'T1', 'T5', 'T4'])
  expect(n.defs).toEqual(['D3', 'D1', 'D5', 'D4'])
  expect(n.persistedEditorThumbLoaded).toBe(true)
  expect(n.persistedImageFileExists).toBe(true)
  expect(n.studyReopened).toBe(true)
  expect(n.persistedDefaultShufflePressed).toBe(true)
  expect(n.persistedStarPressed).toBe(true)
  expect(n.persistedFlashcardImageLoaded).toBe(true)
  expect(n.secondCardUnstarred).toBe(true)
  expect(n.imageRemovedFromEditor).toBe(true)
  expect(n.imageRemovedInDb).toBe(true)
  expect(n.imageOrphanFileRemoved).toBe(true)
  expect(n.matchReopened).toBe(true)
  expect(n.persistedMatchBestMs).toBe(s.matchBestMsAfter)
  expect(n.matchBackToHomeOk).toBe(true)
  expect(n.confirmOpened).toBe(true)
  dialogOk(n.confirmAttrs, n.confirmAttrs.label)
  expect(n.confirmBody).toBe(n.expectedBody)
  expect(n.cancelClosed).toBe(true)
  expect(n.focusReturned).toBe(true)
  expect(n.stillThere).toBe(true)
  expect(n.escapeClosed).toBe(true)
  expect(n.emptyAfterDelete).toBe(true)
  expect(n.setsLeft).toBe(0)

  // launch 3: brand-new clean temp folder, restore full backup .zip with Cancel then Confirm
  const c = launch(dataDir3, '3', { FATEQVIZ_SMOKE_BACKUP_FILE: 'restore-input.zip' })
  const r3 = c.scenario
  expect(c.crash).toBeUndefined()
  expect(c.userData).toBe(dataDir3)
  expect(r3.emptyShown).toBe(true)
  expect(r3.emptyImportBtnVisible).toBe(true)
  expect(r3.emptyImportOpensImportPage).toBe(true)
  expect(r3.initialSets).toBe(0)
  expect(r3.backupDialogOpened).toBe(true)
  expect(r3.confirmOpened).toBe(true)
  expect(r3.confirmHasFile).toBe(true)
  expect(r3.confirmHasCounts).toBe(true)
  expect(r3.confirmButtonText).toBe(r3.expectedConfirmButtonText)
  expect(r3.cancelReturnedToBackup).toBe(true)
  expect(r3.setsAfterCancel).toBe(0)
  expect(r3.restoreSuccess).toBe(true)
  expect(r3.restoreSuccessIcon).toBe(true)
  expect(r3.restoredThemeDark).toBe(true)
  expect(r3.restoredLangRu).toBe(true)
  expect(r3.restoredReducedMotion).toBe(true)
  expect(r3.restoredDbSettings).toEqual({
    defaultShuffle: '1',
    language: 'ru',
    reducedMotion: '1',
    theme: 'dark',
    ttsVoiceUri: 'smoke-ru-voice'
  })
  expect(r3.restoredPills).toEqual({
    all: '4',
    unsorted: '2',
    folders: [{ name: 'Работа 2026', count: '2', pressed: 'false' }]
  })
  expect(r3.restoredTitles).toEqual(['Folder set', 'Second set', 'Smoke set', 'imported-20'])
  expect(r3.restoredSmokeCards).toEqual([
    { term: 'T3 edited', definition: 'D3', starred: 1 },
    { term: 'T1', definition: 'D1', starred: 0 },
    { term: 'T5', definition: 'D5', starred: 0 },
    { term: 'T4', definition: 'D4', starred: 0 }
  ])
  expect(r3.restoredStatsOpened).toBe(true)
  expect(r3.restoredStatsReviews).toBe(s.statsExpectedReviews)
  expect(r3.restoredStatsMastery).toBe(s.statsExpectedMastery)
  expect(r3.restoredDbReviews).toBe(s.statsExpectedReviews)
  expect(r3.restoredDbCardStates).toBe(5)
  expect(r3.restoredEditorThumbLoaded).toBe(true)
  expect(r3.restoredDefaultShufflePressed).toBe(true)
  expect(r3.restoredStarPressed).toBe(true)
  expect(r3.restoredFlashcardImageLoaded).toBe(true)
  expect(r3.preRestoreBakCreated).toBe(true)
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
    rmSync(dataDir3, { recursive: true, force: true })
  }
}, 240000)
