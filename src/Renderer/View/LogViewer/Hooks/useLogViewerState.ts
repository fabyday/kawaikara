import { useRef, useState } from 'react';
import type {
    ApplicationLogDocument,
    ApplicationLogFileReference,
    ApplicationLogFileSummary,
    ApplicationLogGroupSummary,
    ApplicationLogRepository,
} from '../../../../Common/IPC';
import {
    LogColumnWidths,
    LogContextMenuState,
    LogTimestampMode,
    ReadyLogImportSelection,
} from '../Types';

/** Coordinates log viewer state behavior for this View. */
export function useLogViewerState() {
    const [repository, setRepository] =
        useState<ApplicationLogRepository>('application');

    const [groups, setGroups] = useState<ApplicationLogGroupSummary[]>([]);

    const [selectedGroupId, setSelectedGroupId] = useState<string>();

    const [groupQuery, setGroupQuery] = useState('');

    const [files, setFiles] = useState<ApplicationLogFileSummary[]>([]);

    const [activeFile, setActiveFile] = useState<ApplicationLogFileSummary>();

    const [selectedFileNames, setSelectedFileNames] = useState<Set<string>>(
        () => new Set(),
    );

    const [document, setDocument] = useState<ApplicationLogDocument>();

    const [query, setQuery] = useState('');

    const [excludedLevels, setExcludedLevels] = useState<Set<string>>(
        () => new Set(),
    );

    const [excludedSources, setExcludedSources] = useState<Set<string>>(
        () => new Set(),
    );

    const [timestampMode, setTimestampMode] =
        useState<LogTimestampMode>('full');

    const [columnWidths, setColumnWidths] = useState<LogColumnWidths>({
        time: 180,
        level: 92,
        location: 230,
    });

    const [contextMenu, setContextMenu] = useState<LogContextMenuState>();

    const [importSelection, setImportSelection] =
        useState<ReadyLogImportSelection>();

    const [importing, setImporting] = useState(false);

    const [deleteReferences, setDeleteReferences] =
        useState<readonly ApplicationLogFileReference[]>();

    const [deleting, setDeleting] = useState(false);

    const [notice, setNotice] = useState<string>();

    const [loading, setLoading] = useState(true);

    const [error, setError] = useState<string>();

    const scrollRef = useRef<HTMLDivElement>(null);

    const fileListRef = useRef<HTMLDivElement>(null);

    const logEntriesRef = useRef<HTMLDivElement>(null);

    const selectionAnchorRef = useRef<number | undefined>(undefined);

    const followLatestRef = useRef(true);

    const readSequenceRef = useRef(0);

    const listSequenceRef = useRef(0);

    const groupSequenceRef = useRef(0);

    const resizeCleanupRef = useRef<(() => void) | undefined>(undefined);

    const importSelectionRef = useRef<ReadyLogImportSelection | undefined>(
        undefined,
    );

    const activeFileIsCurrent = Boolean(
        activeFile?.repository === 'application' && activeFile.active,
    );

    return {
        repository,
        setRepository,
        groups,
        setGroups,
        selectedGroupId,
        setSelectedGroupId,
        groupQuery,
        setGroupQuery,
        files,
        setFiles,
        activeFile,
        setActiveFile,
        selectedFileNames,
        setSelectedFileNames,
        document,
        setDocument,
        query,
        setQuery,
        excludedLevels,
        setExcludedLevels,
        excludedSources,
        setExcludedSources,
        timestampMode,
        setTimestampMode,
        columnWidths,
        setColumnWidths,
        contextMenu,
        setContextMenu,
        importSelection,
        setImportSelection,
        importing,
        setImporting,
        deleteReferences,
        setDeleteReferences,
        deleting,
        setDeleting,
        notice,
        setNotice,
        loading,
        setLoading,
        error,
        setError,
        scrollRef,
        fileListRef,
        logEntriesRef,
        selectionAnchorRef,
        followLatestRef,
        readSequenceRef,
        listSequenceRef,
        groupSequenceRef,
        resizeCleanupRef,
        importSelectionRef,
        activeFileIsCurrent,
    };
}
