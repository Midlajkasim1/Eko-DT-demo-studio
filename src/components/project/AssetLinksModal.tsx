import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ConfirmButton } from '@/components/ui/ConfirmButton'
import { useConfirm } from '@/hooks/useConfirm'
import { useProjectStore } from '@/store/useProjectStore'
import { hospitalHvacEnabled } from '@/lib/hospitalHvac'
import { useFinStore } from '@/store/useFinStore'
import { useModelStore } from '@/store/useModelStore'
import { useLoadingProgressStore } from '@/store/useLoadingProgressStore'
import type { FragmentsEngine } from '@/lib/fragmentsEngine'
import type { AssetLink, ProjectCamera, RoomHeatReading } from '@/types'
import type { FinEquipment } from '@/types/fin'
import {
  CLIPS,
  KNOWN_TYPES,
  bestMatches,
  defaultClip,
  defaultType,
  elementLabel,
  finGuid,
  finRecordRef,
  foldName,
  isCctv,
  isGuid,
  levelRank,
  linksToCsv,
  listClips,
  mergeLinks,
  parseLinks,
  prepareElements,
  sortLevels,
  spaceLabel,
  suggestAll,
  typeWords,
  type LinkEquipment,
  type ModelElement,
} from '@/lib/assetLinks'
import { holdFinWatch } from '@/lib/finWatch'
import { defaultSpaceModelKeys, guidsInModel, guidsInModels, listModelElements, listScannedModels, roomsContaining, type ScannedModel } from '@/lib/modelElements'
import { ModelElementsPanel } from '@/components/project/ModelElementsPanel'

interface AssetLinksModalProps {
  visible: boolean
  onClose: () => void
  engineRef: React.MutableRefObject<FragmentsEngine | null>
}

type Mode = 'equip' | 'cctv' | 'space'
type Filter = 'all' | 'linked' | 'unlinked' | 'suggested' | 'noroom' | 'problems' | 'added' | 'open'

interface Row {
  key: string
  eq: LinkEquipment | null
  link: AssetLink | null
  /** Linked under an older FIN name; FIN's record id says it is this equipment */
  renamedFrom?: string
}

interface SpaceRow {
  guid: string
  label: string
  el: ModelElement | null
  link: AssetLink | null
}

const ROOM_READINGS = [
  ['temp', 'Temperature'],
  ['hum', 'Humidity'],
  ['comfort', 'CO₂'],
  ['energy', 'Energy'],
] as const satisfies readonly (readonly [RoomHeatReading, string])[]
type RoomSource = 'shared' | RoomHeatReading
type RoomSourcePicker = { guid: string | null; reading: RoomSource }

function modelSpaceLink(el: ModelElement, name = spaceLabel(el)): AssetLink {
  return { kind: 'space', equip: name, guid: el.guid, type: 'SPACE', element: spaceLabel(el), ...(el.level ? { level: el.level } : {}) }
}

function withRoomSource(link: AssetLink, reading: RoomSource, name: string, finId?: string, sharedOnly = false): AssetLink {
  if (reading === 'shared') {
    const next = { ...link, equip: name, finId }
    if (sharedOnly) delete next.heatSources
    return next
  }
  const heatSources = { ...link.heatSources }
  if (name.trim()) heatSources[reading] = name
  else delete heatSources[reading]
  return { ...link, heatSources: Object.keys(heatSources).length ? heatSources : undefined }
}

type Tone = 'ok' | 'auto' | 'warn' | 'bad' | 'none'

const AUTO_MIN = 0.8
const ALL_LEVELS = '*'
const levelLabel = (key: string) => key || 'No level'
const isCctvRow = (r: Row) => (r.eq ? !!r.eq.cctv : r.link?.kind === 'cctv')
const pct = (score: number) => `${Math.round(score * 100)}%`
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`
const KEPT_ON_SAVE = 'Nothing is kept until you press Save.'
const fileLabel = (name: string) => name.split(/[/\\]/).pop() || name
const PICKER_LIMIT = 60

function toLinkEquipment(equipment: FinEquipment[]): LinkEquipment[] {
  const seen = new Map<string, LinkEquipment>()
  for (const e of equipment) {
    if (!e?.name) continue
    const key = foldName(e.name)
    if (!seen.has(key)) seen.set(key, { name: e.name, floor: e.floor, type: e.type, bimId: finGuid(e.bimId) ?? e.bimId, finId: e.finId, cctv: isCctv(e) })
  }
  return [...seen.values()]
}

function newLink(eq: LinkEquipment, guid: string, nameWords: boolean, el?: ModelElement): AssetLink {
  return {
    equip: eq.name,
    guid,
    type: eq.cctv ? 'CCTV' : defaultType(eq, nameWords),
    ...(eq.cctv ? { kind: 'cctv' as const } : {}),
    ...(eq.finId ? { finId: eq.finId } : {}),
    ...(el ? { element: el.name || el.objectType } : {}),
  }
}

const HINTS: Record<Mode, string> = {
  equip: 'Link each FIN equipment to its element in the model, or add one by name and GlobalId. A link keeps the IFC GlobalId, so it carries over to a revised model.',
  cctv: 'Link each FIN camera to its element in the model, or add a camera by name and GlobalId, then set the room it is in. Frame the model as that camera should see the building, then Save this view. Locate in 3D opens that picture. FIN’s bimId is suggested first. Rooms come from the Spaces tab.',
  space: 'Use a shared FIN source for a room, or choose separate sources for its readings. Select rooms to apply a source in bulk.',
}

export function AssetLinksModal({ visible, onClose, engineRef }: AssetLinksModalProps) {
  const currentProject = useProjectStore(s => s.currentProject)
  if (!visible || !currentProject) return null
  // Mounted per opening and per project, so edits never carry over to another project
  return (
    <AssetLinksDialog
      key={currentProject.projectId}
      initial={currentProject.assetLinks ?? []}
      initialSource={currentProject.apiSettings?.dashboardCameraSource === 'model' ? 'model' : 'fin'}
      projectName={currentProject.name}
      nameWords={hospitalHvacEnabled(currentProject)}
      onClose={onClose}
      engineRef={engineRef}
    />
  )
}

type CameraSource = 'fin' | 'model'

interface AssetLinksDialogProps {
  initial: AssetLink[]
  initialSource: CameraSource
  projectName: string
  /** Hospital HVAC graphics on: a unit FIN gives no type is typed by the whole word in its name (AHU, FCU) */
  nameWords: boolean
  onClose: () => void
  engineRef: React.MutableRefObject<FragmentsEngine | null>
}

function AssetLinksDialog({ initial, initialSource, projectName, nameWords, onClose, engineRef }: AssetLinksDialogProps) {
  const equipment = useFinStore(s => s.equipment)
  const excluded = useFinStore(s => s.excluded)
  const finConnected = useFinStore(s => s.isConnected)

  const [links, setLinks] = useState<AssetLink[]>(initial)
  const [mode, setMode] = useState<Mode>('equip')
  const [elements, setElements] = useState<ModelElement[] | null>(null)
  const [scan, setScan] = useState<{ state: 'idle' | 'scanning' | 'error'; message?: string }>({ state: 'idle' })
  const [scanRun, setScanRun] = useState(0)
  const [spaceScanRun, setSpaceScanRun] = useState(0)
  const spaceCache = useRef<ModelElement[] | null>(null)
  const modelSigSeen = useRef<string | null>(null)
  const modelSig = useModelStore(s => s.models.map(m => `${m.modelId}:${m.originalFileName ?? ''}`).join('|'))
  const loadingModels = useLoadingProgressStore(s => s.sessionActive)
  const [present, setPresent] = useState<Set<string> | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [level, setLevel] = useState(ALL_LEVELS)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [picks, setPicks] = useState<Record<string, string>>({})
  const [manualName, setManualName] = useState('')
  const [manualGuid, setManualGuid] = useState('')
  const [modelChoices, setModelChoices] = useState<ScannedModel[]>([])
  const [pickedKeys, setPickedKeys] = useState<string[]>([])
  const [savedByModel, setSavedByModel] = useState<Record<string, string[]>>({})
  const spacePick = useRef<string[] | null>(null)
  const [importText, setImportText] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [loadingFin, setLoadingFin] = useState(false)
  const [findingRooms, setFindingRooms] = useState(false)
  const [undo, setUndo] = useState<{ before: AssetLink[]; after: AssetLink[]; auto?: string[]; rooms?: string[] } | null>(null)
  const [autoKeys, setAutoKeys] = useState<Map<string, string>>(new Map())
  const [autoRooms, setAutoRooms] = useState<Set<string>>(new Set())
  const [pickerFor, setPickerFor] = useState<string | null>(null)
  const [pickerQuery, setPickerQuery] = useState('')
  const [pickerAll, setPickerAll] = useState(false)
  const [roomsFor, setRoomsFor] = useState<string | null>(null)
  const [finFor, setFinFor] = useState<RoomSourcePicker | null>(null)
  const [finQuery, setFinQuery] = useState('')
  const [finKind, setFinKind] = useState<'all' | 'sensor' | 'equip' | 'kpi'>('all')
  const [separateRoom, setSeparateRoom] = useState<string | null>(null)
  const [selectedSpaces, setSelectedSpaces] = useState<Set<string>>(new Set())
  const [batchOpen, setBatchOpen] = useState(false)
  const [batchReading, setBatchReading] = useState<RoomSource>('shared')
  const [batchSource, setBatchSource] = useState<{ name: string; finId?: string }>({ name: '' })
  const [batchSharedOnly, setBatchSharedOnly] = useState(false)
  const spaceFold = useRef('')
  const linksRef = useRef(links)
  const scannedRef = useRef<ModelElement[] | null>(null)
  const declinedRef = useRef<Set<string>>(new Set())
  const declinedRoomsRef = useRef<Set<string>>(new Set())
  const [confirmClose, setConfirmClose] = useState(false)
  const [confirmDialog, askConfirm] = useConfirm()
  const [cameraSource, setCameraSource] = useState<CameraSource>(initialSource)
  const [exportOpen, setExportOpen] = useState(false)
  const [modelView, setModelView] = useState(false)
  const [importFile, setImportFile] = useState<string | null>(null)
  const [showTop, setShowTop] = useState(false)
  const bodyRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLElement>(null)
  const modelCount = useModelStore(s => s.models.filter(m => m.type !== 'glb').length)
  const exportMenu = useRef<HTMLDivElement>(null)
  const spaceMode = mode === 'space'

  const initialText = useMemo(() => JSON.stringify(initial), [initial])
  const dirty = useMemo(() => JSON.stringify(links) !== initialText || cameraSource !== initialSource, [links, initialText, cameraSource, initialSource])
  const requestClose = () => (dirty ? setConfirmClose(true) : onClose())

  useEffect(() => {
    if (confirmClose) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (pickerFor) setPickerFor(null)
      else if (roomsFor) setRoomsFor(null)
      else if (finFor) setFinFor(null)
      else if (exportOpen) setExportOpen(false)
      else if (dirty) setConfirmClose(true)
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dirty, confirmClose, onClose, pickerFor, roomsFor, finFor, exportOpen])

  useEffect(() => {
    if (!exportOpen) return
    const onPointer = (e: MouseEvent) => {
      if (!exportMenu.current?.contains(e.target as Node)) setExportOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    return () => document.removeEventListener('mousedown', onPointer)
  }, [exportOpen])

  useEffect(() => { linksRef.current = links }, [links])
  useEffect(() => {
    if (pickerFor) document.querySelector('.al-picker')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [pickerFor])

  // Links sure matches and camera rooms; never redoes what the user undid
  const runAuto = useCallback(async (found: ModelElement[], equipment: FinEquipment[]) => {
    const finL = toLinkEquipment(equipment)
    if (!found.length || !finL.length) return
    const engine = engineRef.current
    const bimIds = finL.flatMap(eq => (isGuid(eq.bimId) ? [eq.bimId] : []))
    const presentSet = engine && bimIds.length ? await guidsInModels(engine, bimIds).catch(() => null) : null
    const sugg = suggestAll(finL, prepareElements(found), presentSet, nameWords)
    const current = linksRef.current
    const machines = current.filter(l => l.kind !== 'space')
    const named = new Set(machines.map(l => foldName(l.equip)))
    const finIds = new Set(machines.flatMap(l => (l.finId ? [l.finId] : [])))
    const open = finL.filter(eq => !named.has(foldName(eq.name)) && !(eq.finId && finIds.has(eq.finId)) && !declinedRef.current.has(foldName(eq.name)))
    // Only FIN's own bimId links by itself; name likeness stays a suggestion
    const matches = bestMatches(open, sugg, new Set(machines.map(l => l.guid)), 1)
    const byG = new Map(found.map(e => [e.guid, e]))
    const added = matches.map(({ eq, s }) => newLink(eq, s.guid, nameWords, byG.get(s.guid)))

    const cameras = new Set(finL.filter(eq => eq.cctv).map(eq => foldName(eq.name)))
    const isCam = (l: AssetLink) => l.kind === 'cctv' || cameras.has(foldName(l.equip))
    const rooms = current.filter(l => l.kind === 'space').map(l => l.guid)
    const needRoom = [...machines, ...added].filter(l => isCam(l) && !l.room && !declinedRoomsRef.current.has(foldName(l.equip)))
    const roomOf = engine && rooms.length && needRoom.length
      ? await roomsContaining(engine, needRoom.map(l => l.guid), rooms).catch(() => new Map<string, string>())
      : new Map<string, string>()
    // Edited meanwhile: leave it to the buttons
    if ((!added.length && !roomOf.size) || linksRef.current !== current) return
    const withRoom = (l: AssetLink): AssetLink => {
      const room = l.kind !== 'space' && isCam(l) && !l.room ? roomOf.get(l.guid) : undefined
      return room ? { ...l, kind: 'cctv', room } : l
    }
    const next = [...current.map(withRoom), ...added.map(withRoom)]
    const keys = matches.map(m => foldName(m.eq.name))
    const roomKeys = needRoom.filter(l => roomOf.has(l.guid)).map(l => foldName(l.equip))
    setUndo({ before: current, after: next, auto: keys, rooms: roomKeys })
    setLinks(next)
    setAutoKeys(prev => new Map([...prev, ...matches.map(m => [foldName(m.eq.name), m.s.reason] as [string, string])]))
    setAutoRooms(prev => new Set([...prev, ...roomKeys]))
    setNotice(null)
    setError(null)
  }, [engineRef, nameWords])

  const fillRoom = async (key: string, guid: string) => {
    const engine = engineRef.current
    const rooms = linksRef.current.filter(l => l.kind === 'space').map(l => l.guid)
    if (!engine || !rooms.length) return
    const room = (await roomsContaining(engine, [guid], rooms).catch(() => new Map<string, string>())).get(guid)
    if (!room) return
    setLinks(prev => prev.map(l => (l.kind !== 'space' && l.guid === guid && foldName(l.equip) === key && !l.room ? { ...l, kind: 'cctv', room } : l)))
    setAutoRooms(prev => new Set(prev).add(key))
  }

  // Undo holds until the next edit
  const bulk = (next: AssetLink[], message: string) => {
    setUndo({ before: links, after: next })
    setLinks(next)
    setNotice(message)
    setError(null)
  }
  const canUndo = !!undo && undo.after === links
  const undoBulk = () => {
    if (!undo || undo.after !== links) return
    setLinks(undo.before)
    if (undo.auto?.length) {
      for (const key of undo.auto) declinedRef.current.add(key)
      setAutoKeys(prev => new Map([...prev].filter(([k]) => !undo.auto!.includes(k))))
    }
    if (undo.rooms?.length) {
      for (const key of undo.rooms) declinedRoomsRef.current.add(key)
      setAutoRooms(prev => new Set([...prev].filter(k => !undo.rooms!.includes(k))))
    }
    setUndo(null)
    setNotice('Undone.')
  }

  useEffect(() => {
    if (spaceMode || loadingModels) return
    const engine = engineRef.current
    const job = !engine
      ? Promise.reject(new Error('the 3D viewer is not ready.'))
      : listModelElements(engine, 'equip')
    let cancelled = false
    job.then(
      found => {
        if (cancelled) return
        scannedRef.current = found
        setElements(found)
        setScan({ state: 'idle' })
        void runAuto(found, useFinStore.getState().equipment)
      },
      (e: unknown) => {
        if (cancelled) return
        setElements(null)
        setScan({ state: 'error', message: e instanceof Error ? e.message : String(e) })
      },
    )
    return () => { cancelled = true }
  }, [scanRun, engineRef, spaceMode, loadingModels, runAuto])

  /* Names of the loaded files only. The rooms themselves wait for Scan. */
  useEffect(() => {
    if (mode !== 'space') return
    const engine = engineRef.current
    if (!engine) return
    const models = listScannedModels(engine)
    const known = new Set(models.map(m => m.key))
    const picked = spacePick.current == null
      ? defaultSpaceModelKeys(models)
      : spacePick.current.filter(k => known.has(k))
    spacePick.current = picked
    setModelChoices(models)
    setPickedKeys(picked)
    if (modelSigSeen.current == null) {
      modelSigSeen.current = modelSig
      return
    }
    if (modelSigSeen.current !== modelSig) {
      modelSigSeen.current = modelSig
      setNotice('A model was added or changed. Scan to update the room list. Saved rooms stay as they are.')
    }
  }, [mode, modelSig, engineRef])

  useEffect(() => {
    if (!spaceScanRun || mode !== 'space') return
    const engine = engineRef.current
    const job = !engine
      ? Promise.reject(new Error('the 3D viewer is not ready.'))
      : listModelElements(engine, 'space', spacePick.current ?? [])
    let cancelled = false
    job.then(
      found => {
        if (cancelled) return
        spaceCache.current = found
        setElements(found)
        setScan({ state: 'idle' })
      },
      (e: unknown) => {
        if (cancelled) return
        setScan({ state: 'error', message: e instanceof Error ? e.message : String(e) })
      },
    )
    return () => { cancelled = true }
  }, [spaceScanRun, mode, engineRef])

  const [clipFiles, setClipFiles] = useState<{ names: string[]; listed: boolean }>({ names: CLIPS, listed: false })
  useEffect(() => {
    let live = true
    void listClips().then(found => { if (live) setClipFiles(found) })
    return () => { live = false }
  }, [])
  const clipOptions = useMemo(() => {
    const saved = links.flatMap(l => (l.kind === 'cctv' && l.clip && l.clip !== 'none' ? [l.clip] : []))
    return [...new Set([...clipFiles.names, ...saved])].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  }, [clipFiles, links])

  // FIN equipment is read only while a watch is held
  const [finWaiting, setFinWaiting] = useState(true)
  useEffect(() => {
    if (!finConnected) return
    const release = holdFinWatch()
    const fetchIfEmpty = () => {
      const fin = useFinStore.getState()
      if (fin.equipment.length) return
      void fin.fetchEquipment().then(() => {
        const eq = useFinStore.getState().equipment
        if (eq.length && scannedRef.current) void runAuto(scannedRef.current, eq)
      })
    }
    fetchIfEmpty()
    const poll = setInterval(fetchIfEmpty, 3000)
    const giveUp = setTimeout(() => setFinWaiting(false), 60000)
    return () => {
      release()
      clearInterval(poll)
      clearTimeout(giveUp)
    }
  }, [finConnected, runAuto])
  const readingFin = finConnected && !equipment.length && finWaiting

  const switchMode = (next: Mode) => {
    if (next === mode) return
    bodyRef.current?.scrollTo({ top: 0 })
    setMode(next)
    setQuery('')
    setFilter('all')
    setLevel(ALL_LEVELS)
    setCollapsed(new Set())
    setPickerFor(null)
    setRoomsFor(null)
    setFinFor(null)
    setSeparateRoom(null)
    setBatchOpen(false)
    setSelectedSpaces(new Set())
    setNotice(null)
    setError(null)
    if (next === 'space') {
      spaceFold.current = ''
      setElements(spaceCache.current)
      setScan({ state: 'idle' })
      return
    }
    // Equipment and CCTV read the same elements
    if (mode !== 'space') return
    setElements(null)
    setScan({ state: 'scanning' })
  }

  const rescan = () => {
    setScan({ state: 'scanning' })
    if (mode === 'space') setSpaceScanRun(n => n + 1)
    else setScanRun(n => n + 1)
  }

  const applySpacePick = (next: string[]) => {
    spacePick.current = next
    setPickedKeys(next)
  }

  const allModelsPicked = modelChoices.every(m => pickedKeys.includes(m.key))

  const reloadFin = async () => {
    setLoadingFin(true)
    try {
      await useFinStore.getState().fetchEquipment()
      if (scannedRef.current) void runAuto(scannedRef.current, useFinStore.getState().equipment)
    } finally { setLoadingFin(false) }
  }

  const equipLinks = useMemo(() => links.filter(l => l.kind !== 'space'), [links])
  const spaceLinks = useMemo(() => links.filter(l => l.kind === 'space'), [links])
  const spaceGuidKey = useMemo(() => spaceLinks.map(l => l.guid).sort().join(','), [spaceLinks])
  useEffect(() => {
    if (mode !== 'space' || loadingModels) return
    const engine = engineRef.current
    const guids = spaceGuidKey ? spaceGuidKey.split(',') : []
    if (!engine || !guids.length || !modelChoices.length) {
      setSavedByModel({})
      return
    }
    let cancelled = false
    void (async () => {
      const next: Record<string, string[]> = {}
      for (const choice of modelChoices) {
        try {
          const found = await guidsInModel(engine, choice.key, guids)
          if (found.length) next[choice.key] = found
        } catch { /* this file is not ready to answer */ }
        if (cancelled) return
      }
      if (!cancelled) setSavedByModel(next)
    })()
    return () => { cancelled = true }
  }, [mode, loadingModels, spaceGuidKey, modelChoices, engineRef])

  const finBimIds = useMemo(() => equipment.flatMap(e => {
    const guid = e && finGuid(e.bimId)
    return guid ? [guid] : []
  }), [equipment])
  const guidKey = useMemo(() => [...new Set([...links.map(l => l.guid), ...finBimIds])].sort().join(','), [links, finBimIds])
  useEffect(() => {
    const engine = engineRef.current
    if (loadingModels || !engine || !guidKey) return
    let cancelled = false
    guidsInModels(engine, guidKey.split(',')).then(
      found => { if (!cancelled) setPresent(found) },
      () => { if (!cancelled) setPresent(null) },
    )
    return () => { cancelled = true }
  }, [guidKey, elements, engineRef, loadingModels])

  const prepared = useMemo(() => (!spaceMode && elements ? prepareElements(elements) : []), [elements, spaceMode])
  const byGuid = useMemo(() => new Map((elements ?? []).map(e => [e.guid, e])), [elements])

  const finList = useMemo(() => toLinkEquipment(equipment), [equipment])
  const suggestions = useMemo(() => suggestAll(finList, prepared, present, nameWords), [finList, prepared, present, nameWords])

  const allRows = useMemo<Row[]>(() => {
    const finKeys = new Set(finList.map(eq => foldName(eq.name)))
    const byFold = new Map(equipLinks.map(l => [foldName(l.equip), l]))
    const byFinId = new Map(equipLinks.filter(l => l.finId).map(l => [l.finId as string, l]))
    const used = new Set<AssetLink>()
    const out: Row[] = []
    for (const eq of finList) {
      const key = foldName(eq.name)
      let link = byFold.get(key) ?? null
      let renamedFrom: string | undefined
      if (!link && eq.finId) {
        const moved = byFinId.get(eq.finId)
        if (moved && !used.has(moved) && !finKeys.has(foldName(moved.equip))) {
          link = moved
          renamedFrom = moved.equip
        }
      }
      if (link) used.add(link)
      out.push({ key, eq, link, renamedFrom })
    }
    for (const link of equipLinks) if (!used.has(link)) out.push({ key: foldName(link.equip), eq: null, link })
    const nameOf = (r: Row) => r.eq?.name ?? r.link?.equip ?? ''
    return out.sort((a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { numeric: true }))
  }, [equipLinks, finList])

  const equipRows = useMemo(() => allRows.filter(r => !isCctvRow(r)), [allRows])
  const cctvRows = useMemo(() => allRows.filter(isCctvRow), [allRows])
  const rows = mode === 'cctv' ? cctvRows : equipRows
  const equipLinkedCount = equipRows.filter(r => r.link).length
  const cctvLinkedCount = cctvRows.filter(r => r.link).length
  const roomsByGuid = useMemo(() => new Map(spaceLinks.map(l => [l.guid, l])), [spaceLinks])
  const roomName = (guid: string) => roomsByGuid.get(guid)?.equip

  const spaceRows = useMemo<SpaceRow[]>(() => {
    if (mode !== 'space') return []
    const linked = new Map(spaceLinks.map(l => [l.guid, l]))
    const seen = new Set<string>()
    const out: SpaceRow[] = []
    for (const el of elements ?? []) {
      seen.add(el.guid)
      out.push({ guid: el.guid, label: spaceLabel(el), el, link: linked.get(el.guid) ?? null })
    }
    for (const link of spaceLinks) {
      if (seen.has(link.guid)) continue
      out.push({ guid: link.guid, label: link.element || link.equip, el: null, link })
    }
    const nameOf = (r: SpaceRow) => r.link?.equip || r.label
    return out.sort((a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { numeric: true }))
  }, [mode, elements, spaceLinks])

  const rowLevel = (r: Row) => r.eq?.floor || (r.link ? byGuid.get(r.link.guid)?.level : '') || ''
  const spaceLevel = (r: SpaceRow) => r.el?.level || r.link?.level || ''
  const levels = (() => {
    const byKey = new Map<string, { key: string; total: number; done: number; elevation?: number }>()
    const count = (key: string, done: boolean, elevation?: number) => {
      const lv = byKey.get(key) ?? { key, total: 0, done: 0 }
      lv.total++
      if (done) lv.done++
      if (elevation !== undefined) lv.elevation = Math.min(lv.elevation ?? elevation, elevation)
      byKey.set(key, lv)
    }
    if (mode === 'space') for (const r of spaceRows) count(spaceLevel(r), !!r.link, r.el?.elevation)
    else for (const r of rows) count(rowLevel(r), !!r.link, r.link ? byGuid.get(r.link.guid)?.elevation : undefined)
    return sortLevels([...byKey.values()])
  })()
  const levelKey = levels.some(l => l.key === level) ? level : ALL_LEVELS
  const inLevel = (key: string) => levelKey === ALL_LEVELS || key === levelKey
  const scoped = rows.filter(r => inLevel(rowLevel(r)))
  const scopedSpaces = spaceRows.filter(r => inLevel(spaceLevel(r)))
  const where = levelKey === ALL_LEVELS ? '' : ` on ${levelLabel(levelKey)}`
  const scopeText = levelKey === ALL_LEVELS ? 'in this tab' : `on ${levelLabel(levelKey)}`
  const showLevelHeads = mode === 'space'
    ? levels.length > 0
    : levels.length > 1 || (levels.length === 1 && levels[0].key !== '')
  const levelMark = `${levels.length}:${levels.map(l => l.key).join('\0')}`
  useEffect(() => {
    if (mode !== 'space' || !levels.length || spaceFold.current === levelMark) return
    spaceFold.current = levelMark
    setCollapsed(new Set(levels.map(l => l.key)))
  }, [mode, levelMark, levels])

  const groupRows = <T,>(list: T[], levelOf: (r: T) => string) => {
    const byKey = new Map<string, T[]>()
    for (const r of list) byKey.set(levelOf(r), [...(byKey.get(levelOf(r)) ?? []), r])
    return levels.filter(l => byKey.has(l.key)).map(l => ({ key: l.key, rows: byKey.get(l.key)! }))
  }
  const toggleLevel = (key: string) => setCollapsed(prev => {
    const next = new Set(prev)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    return next
  })

  const linkedBy = useMemo(() => {
    const out = new Map<string, string[]>()
    for (const l of equipLinks) out.set(l.guid, [...(out.get(l.guid) ?? []), l.equip])
    return out
  }, [equipLinks])

  const label = (guid: string) => {
    const el = byGuid.get(guid)
    return el ? el.name || el.objectType || el.category : undefined
  }

  const statusOf = (row: Row): { tone: Tone; text: string } => {
    if (row.link) {
      if (present && !present.has(row.link.guid) && !byGuid.has(row.link.guid)) return { tone: 'bad', text: 'Not in model' }
      if (row.renamedFrom) return { tone: 'warn', text: `Renamed in FIN (was ${row.renamedFrom})` }
      if (!row.eq && finList.length) return { tone: 'warn', text: 'Not in FIN' }
      if (autoKeys.has(row.key)) return { tone: 'auto', text: 'Linked automatically' }
      return { tone: 'ok', text: 'Linked' }
    }
    const best = suggestions.get(row.key)?.[0]
    return best ? { tone: 'none', text: `Suggested ${pct(best.score)}` } : { tone: 'none', text: 'Not linked' }
  }

  const forget = (key: string) => {
    if (autoKeys.has(key)) setAutoKeys(prev => new Map([...prev].filter(([k]) => k !== key)))
  }

  const spaceStatus = (row: SpaceRow): { tone: Tone; text: string } => {
    if (!row.link) return { tone: 'none', text: 'Not added' }
    if (present && !present.has(row.guid) && !row.el) return { tone: 'bad', text: 'Not in model' }
    return { tone: 'ok', text: 'Added' }
  }

  const linkRow = (row: Row, guid: string) => {
    const name = row.eq?.name ?? row.link?.equip
    if (!name) return
    const el = byGuid.get(guid)
    const finId = row.eq?.finId ?? row.link?.finId
    const cctv = isCctvRow(row)
    const sameRecord = !row.link?.finId || finRecordRef(row.link.finId) === finRecordRef(finId)
    const next: AssetLink = {
      equip: name,
      guid,
      type: row.link?.type || (cctv ? 'CCTV' : defaultType(row.eq ?? { name }, nameWords)),
      ...(cctv ? { kind: 'cctv' as const } : {}),
      ...(finId ? { finId } : {}),
      ...(el ? { element: el.name || el.objectType } : {}),
      ...(cctv && row.link?.room && row.link.guid === guid ? { room: row.link.room } : {}),
      ...(cctv && row.link?.clip ? { clip: row.link.clip } : {}),
      ...(cctv && row.link?.view ? { view: row.link.view } : {}),
      ...(!cctv && sameRecord && row.link?.servedRoomGuids ? { servedRoomGuids: row.link.servedRoomGuids } : {}),
    }
    setLinks(prev => [...prev.filter(l => l.kind === 'space' || (l !== row.link && foldName(l.equip) !== row.key)), next])
    forget(row.key)
    setPickerFor(null)
    if (cctv && !next.room) {
      setAutoRooms(prev => new Set([...prev].filter(k => k !== row.key)))
      void fillRoom(row.key, guid)
    }
  }

  const unlink = (row: Row) => {
    declinedRef.current.add(row.key)
    forget(row.key)
    if (roomsFor === row.key) setRoomsFor(null)
    setLinks(prev => prev.filter(l => l !== row.link))
  }
  const openPicker = (row: Row) => {
    setRoomsFor(null)
    setPickerFor(pickerFor === row.key ? null : row.key)
    setPickerQuery(finGuid(row.eq?.bimId) ?? '')
    setPickerAll(false)
  }
  const setType = (row: Row, type: string) => setLinks(prev => prev.map(l => (l === row.link ? { ...l, type: type.toUpperCase() } : l)))
  const setClip = (row: Row, clip: string) => setLinks(prev => prev.map(l => {
    if (l !== row.link) return l
    const next: AssetLink = { ...l }
    if (clip) next.clip = clip
    else delete next.clip
    return next
  }))
  const setCamView = (row: Row, view: ProjectCamera | null) => setLinks(prev => prev.map(l => {
    if (l !== row.link) return l
    const next: AssetLink = { ...l }
    if (view) next.view = view
    else delete next.view
    return next
  }))
  const saveCamView = (row: Row) => {
    const shot = (window as { EKO_HOST_ENGINE?: { captureCamera?: () => ProjectCamera | null } }).EKO_HOST_ENGINE?.captureCamera?.()
    if (shot) setCamView(row, shot)
  }
  const followRename = (row: Row) => setLinks(prev => prev.map(l => (l === row.link && row.eq ? { ...l, equip: row.eq.name } : l)))
  const setRoom = (row: Row, room: string | null) => {
    setLinks(prev => prev.map(l => {
      if (l !== row.link) return l
      const next: AssetLink = { ...l, kind: 'cctv' }
      if (room) next.room = room
      else delete next.room
      return next
    }))
    if (!room) declinedRoomsRef.current.add(row.key)
    setAutoRooms(prev => new Set([...prev].filter(k => k !== row.key)))
    setPicks(prev => ({ ...prev, [`room:${row.key}`]: '' }))
  }

  const pickedRoom = (text: string | undefined): string | null => {
    const t = (text ?? '').trim()
    if (isGuid(t)) return t
    const hits = spaceLinks.filter(l => l.equip === t)
    return hits.length === 1 ? hits[0].guid : null
  }

  const setServedRooms = (row: Row, servedRoomGuids: string[]) => {
    setLinks(prev => prev.map(link => link === row.link
      ? { ...link, ...(row.eq?.finId && !link.finId ? { finId: row.eq.finId } : {}), servedRoomGuids }
      : link))
    setPicks(prev => ({ ...prev, [`room:${row.key}`]: '' }))
  }

  const findRooms = async () => {
    const engine = engineRef.current
    const cams = scoped.flatMap(r => (r.link && !r.link.room ? [r.link] : []))
    if (!engine || !cams.length || !spaceLinks.length) return
    setFindingRooms(true)
    setError(null)
    try {
      const found = await roomsContaining(engine, cams.map(l => l.guid), spaceLinks.map(l => l.guid))
      const want = new Set(cams.map(l => foldName(l.equip)))
      setLinks(prev => prev.map(l => {
        const room = l.kind !== 'space' && !l.room && want.has(foldName(l.equip)) ? found.get(l.guid) : undefined
        return room ? { ...l, kind: 'cctv' as const, room } : l
      }))
      setAutoRooms(prev => new Set([...prev, ...cams.filter(l => found.has(l.guid)).map(l => foldName(l.equip))]))
      setNotice(`Found the room of ${cams.filter(l => found.has(l.guid)).length} of ${plural(cams.length, 'camera')}${where} from the model. Check them, then save.`)
    } catch (e) {
      setError(`Rooms not found. ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setFindingRooms(false)
    }
  }

  const addSpace = (el: ModelElement, heatName?: string) => {
    const labelText = spaceLabel(el)
    const name = (heatName || labelText).trim()
    if (!name) return
    const next = modelSpaceLink(el, name)
    setLinks(prev => [...prev.filter(l => !(l.kind === 'space' && l.guid === el.guid)), next])
  }

  const addSpaces = (els: ModelElement[], why = '') => {
    const taken = new Set(spaceLinks.map(l => l.guid))
    const fresh = els.filter(el => el.guid && !taken.has(el.guid))
    if (!fresh.length) return
    const next = fresh.map(el => modelSpaceLink(el))
    const guids = new Set(next.map(l => l.guid))
    bulk([...links.filter(l => !(l.kind === 'space' && guids.has(l.guid))), ...next], `Added ${plural(next.length, 'room')}${why} from the model, each named by its room label. Save to keep them.`)
  }

  const addManualSpace = () => {
    const guid = manualGuid.trim()
    const name = manualName.trim()
    if (!isGuid(guid) || !name) return
    const el = mode === 'space' ? byGuid.get(guid) : undefined
    if (el) addSpace(el, name)
    else {
      const next: AssetLink = { kind: 'space', equip: name, guid, type: 'SPACE', element: name }
      setLinks(prev => [...prev.filter(l => !(l.kind === 'space' && l.guid === guid)), next])
    }
    setManualName('')
    setManualGuid('')
  }

  const addManualLink = () => {
    const guid = manualGuid.trim()
    const name = manualName.trim()
    if (!isGuid(guid) || !name || mode === 'space') return
    const el = byGuid.get(guid)
    const cctv = mode === 'cctv'
    const key = foldName(name)
    const next: AssetLink = {
      equip: name,
      guid,
      type: cctv ? 'CCTV' : defaultType({ name }, nameWords),
      ...(cctv ? { kind: 'cctv' as const } : {}),
      ...(el ? { element: el.name || el.objectType } : { element: name }),
    }
    setLinks(prev => [...prev.filter(l => l.kind === 'space' || foldName(l.equip) !== key), next])
    setManualName('')
    setManualGuid('')
  }

  const setSpaceName = (guid: string, name: string) => {
    setLinks(prev => prev.map(l => (l.kind === 'space' && l.guid === guid) ? { ...l, element: name } : l))
  }

  const sourceId = (name: string) => {
    const key = foldName(name)
    return finList.find(eq => !eq.cctv && foldName(eq.name) === key)?.finId ??
      (excluded || []).flatMap(eq => eq.points || []).find(p => foldName(p.navName) === key)?.id
  }

  const setRoomSource = (guid: string, reading: RoomSource, name: string, finId?: string) => {
    const id = reading === 'shared' ? finId ?? sourceId(name) : undefined
    setLinks(prev => prev.map(l => l.kind === 'space' && l.guid === guid ? withRoomSource(l, reading, name, id) : l))
  }

  const openSourcePicker = (guid: string | null, reading: RoomSource) => {
    setFinQuery('')
    setFinKind(reading === 'energy' ? 'kpi' : 'all')
    setFinFor(finFor?.guid === guid && finFor.reading === reading ? null : { guid, reading })
  }

  const selectSpaces = (guids: string[], selected: boolean) => {
    setSelectedSpaces(prev => {
      const next = new Set(prev)
      for (const guid of guids) {
        if (selected) next.add(guid)
        else next.delete(guid)
      }
      return next
    })
  }

  const updateSpaceSources = (rows: SpaceRow[], edit: (link: AssetLink) => AssetLink, message: string) => {
    const updates = rows.flatMap(row => {
      const link = row.link ?? (row.el ? modelSpaceLink(row.el) : null)
      return link ? [edit(link)] : []
    })
    if (!updates.length) return
    const byGuid = new Map(updates.map(link => [link.guid, link]))
    bulk([...links.filter(link => link.kind !== 'space' || !byGuid.has(link.guid)), ...updates], message)
  }

  const sensorEq = (eq: { name: string; type?: string }) => {
    const name = eq.name.toUpperCase()
    return /SENSOR/.test(`${eq.type || ''} ${name}`) || /(?:^|[^A-Z0-9])(?:IAQ|IS)[^A-Z0-9]*\d/.test(name)
  }

  const unlinkSpace = (guid: string) => setLinks(prev => prev.filter(l => !(l.kind === 'space' && l.guid === guid)))
  const removeSpaces = (guids: string[], why = '') => {
    const drop = new Set(guids)
    if (!drop.size) return
    bulk(links.filter(l => !(l.kind === 'space' && drop.has(l.guid))), `Removed ${plural(drop.size, 'room')}${why}. Save to keep this.`)
  }

  const thing = mode === 'cctv' ? { one: 'camera', many: 'cameras' } : { one: 'equipment', many: 'equipment' }
  const unlinked = scoped.filter(r => r.eq && !r.link).map(r => r.eq as LinkEquipment)
  const autoMatches = bestMatches(unlinked, suggestions, new Set(equipLinks.map(l => l.guid)), AUTO_MIN)

  const linkAll = () => {
    const added = autoMatches.map(({ eq, s }) => newLink(eq, s.guid, nameWords, byGuid.get(s.guid)))
    const next = [...links, ...added]
    setUndo({ before: links, after: next, auto: autoMatches.map(m => foldName(m.eq.name)) })
    setLinks(next)
    setAutoKeys(prev => new Map([...prev, ...autoMatches.map(m => [foldName(m.eq.name), m.s.reason] as [string, string])]))
    setNotice(null)
    setError(null)
  }

  const linkKind = (l: AssetLink): Mode => l.kind === 'space' ? 'space' : l.kind === 'cctv' ? 'cctv' : 'equip'
  const doImport = () => {
    const parsed = parseLinks(importText ?? '', nameWords)
    if (!parsed.links) {
      setError(parsed.error ?? 'Nothing to import.')
      return
    }
    const picked = parsed.links.filter(l => linkKind(l) === mode)
    if (!picked.length) {
      const name = mode === 'equip' ? 'equipment' : mode === 'cctv' ? 'camera' : 'room'
      setError(`That file has no ${name} links.`)
      return
    }
    const merged = mergeLinks(links, picked)
    setImportText(null)
    const which = mode === 'equip' ? 'equipment' : mode === 'cctv' ? 'camera' : 'room'
    bulk(merged.links, `Imported ${merged.added} new and ${merged.replaced} replaced ${which} links. Save to keep them.`)
  }

  const readFile = async (file: File | undefined) => {
    setImportFile(file?.name ?? null)
    if (file) setImportText(await file.text())
  }

  const downloadCsv = (rows: AssetLink[], file: string) => {
    const url = URL.createObjectURL(new Blob([linksToCsv(rows)], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${projectName || 'project'}-${file}.csv`
    a.click()
    URL.revokeObjectURL(url)
    setExportOpen(false)
  }
  const equipCsv = links.filter(l => l.kind !== 'space' && l.kind !== 'cctv')
  const cameraCsv = links.filter(l => l.kind === 'cctv')
  const roomCsv = links.filter(l => l.kind === 'space')
  const tabCsv = mode === 'cctv' ? cameraCsv : mode === 'space' ? roomCsv : equipCsv
  const tabFile = mode === 'cctv' ? 'cctv' : mode === 'space' ? 'spaces' : 'equipment'

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    try {
      if (cameraSource !== initialSource) {
        const api = { ...(useProjectStore.getState().currentProject?.apiSettings ?? {}) }
        if (cameraSource === 'model') api.dashboardCameraSource = 'model'
        else delete api.dashboardCameraSource
        await useProjectStore.getState().saveApiSettings(api)
      }
      // Backfill levels of rooms saved without one
      const scanned = new Map((spaceCache.current ?? []).map(e => [e.guid, e.level]))
      await useProjectStore.getState().saveAssetLinks(links.map(l => l.kind === 'space' ? {
        ...l,
        equip: l.equip.trim() || l.element || l.guid,
        level: l.level || scanned.get(l.guid),
      } : l))
      onClose()
    } catch (e) {
      setError(`Not saved. ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setSaving(false)
    }
  }

  const statuses = new Map(rows.map(r => [r, statusOf(r)]))
  const q = query.trim().toLowerCase()
  const suggestedKeys = new Set(autoMatches.map(m => foldName(m.eq.name)))
  const shown = scoped.filter(r => {
    const st = statuses.get(r)!
    if (filter === 'linked' && !r.link) return false
    if (filter === 'unlinked' && r.link) return false
    if (filter === 'suggested' && !suggestedKeys.has(r.key)) return false
    if (filter === 'noroom' && !(r.link && !r.link.room)) return false
    if (filter === 'problems' && st.tone !== 'bad' && st.tone !== 'warn') return false
    if (!q) return true
    const text = `${r.eq?.name ?? ''} ${r.link?.equip ?? ''} ${r.eq?.floor ?? ''} ${r.link ? label(r.link.guid) ?? r.link.element ?? '' : ''} ${r.link?.guid ?? ''} ${r.link?.room ? roomName(r.link.room) ?? '' : ''}`
    return text.toLowerCase().includes(q)
  })
  const problemCount = scoped.filter(r => ['bad', 'warn'].includes(statuses.get(r)!.tone)).length
  const spaceStatuses = new Map(spaceRows.map(r => [r, spaceStatus(r)]))
  const shownSpaces = scopedSpaces.filter(r => {
    if (filter === 'added' && !r.link) return false
    if (filter === 'open' && r.link) return false
    if (!q) return true
    const text = `${r.label} ${r.link?.equip ?? ''} ${Object.values(r.link?.heatSources ?? {}).join(' ')} ${r.guid} ${r.el?.modelName ?? ''}`
    return text.toLowerCase().includes(q)
  })
  const listedSpaceGuids = shownSpaces.map(row => row.guid)
  const allListedSelected = listedSpaceGuids.length > 0 && listedSpaceGuids.every(guid => selectedSpaces.has(guid))
  const selectedSpaceRows = spaceRows.filter(row => selectedSpaces.has(row.guid))
  const addedCount = scopedSpaces.filter(r => r.link).length
  const openCount = scopedSpaces.filter(r => !r.link).length
  const openByModel = new Map<string, ModelElement[]>()
  const addedByModel = new Map<string, string[]>()
  for (const row of spaceRows) {
    if (!row.el) continue
    if (!row.link) {
      const list = openByModel.get(row.el.modelName) ?? []
      list.push(row.el)
      openByModel.set(row.el.modelName, list)
    } else {
      const list = addedByModel.get(row.el.modelName) ?? []
      list.push(row.guid)
      addedByModel.set(row.el.modelName, list)
    }
  }

  const scanText = loadingModels
    ? 'Models are still loading.'
    : scan.state === 'scanning'
    ? 'Reading the model…'
    : scan.state === 'error'
      ? `Model not read: ${scan.message}`
      : mode === 'space'
        ? elements
          ? !modelChoices.length
            ? 'No model is loaded.'
            : pickedKeys.length
              ? `${elements.length.toLocaleString()} rooms from ${pickedKeys.length} of ${modelChoices.length} models`
              : 'No model ticked. Tick a model, then Scan.'
          : spaceLinks.length
            ? `${spaceLinks.length} saved rooms. Scan only to look for new ones.`
            : 'Not scanned. Tick a model, then Scan.'
        : elements
          ? `${elements.length.toLocaleString()} equipment elements in the loaded models`
          : 'No model read yet'
  const camsWithoutRoom = scoped.filter(r => r.link && !r.link.room).length
  const tabAuto = rows.filter(r => r.link && autoKeys.has(r.key)).length
  const tabAutoRooms = mode === 'cctv' ? rows.filter(r => r.link?.room && autoRooms.has(r.key)).length : 0
  const bannerHead = tabAuto
    ? `${plural(tabAuto, thing.one, thing.many)} linked automatically${tabAutoRooms ? `, ${tabAutoRooms} with the room found in the model` : ''}.`
    : `Room found automatically for ${plural(tabAutoRooms, 'camera')}.`
  const tabLinks = scoped.flatMap(r => (r.link ? [r.link] : []))
  const missingLinks = scoped.flatMap(r => (r.link && statuses.get(r)!.tone === 'bad' ? [r.link] : []))
  const roomLinks = scoped.flatMap(r => (r.link?.room ? [r.link] : []))
  const addedSpaces = scopedSpaces.flatMap(r => (r.link ? [r.guid] : []))
  const missingSpaces = scopedSpaces.flatMap(r => (spaceStatuses.get(r)!.tone === 'bad' ? [r.guid] : []))

  const unlinkAll = () => {
    for (const r of scoped) if (r.link) declinedRef.current.add(r.key)
    const drop = new Set(tabLinks)
    if (drop.size) bulk(links.filter(l => !drop.has(l)), `Unlinked ${plural(drop.size, thing.one, thing.many)}${where}. Save to keep this.`)
  }
  const unlinkMissing = () => {
    const drop = new Set(missingLinks)
    if (drop.size) bulk(links.filter(l => !drop.has(l)), `Unlinked ${plural(drop.size, thing.one, thing.many)}${where} whose element is not in the loaded models. Save to keep this.`)
  }
  const clearRooms = () => {
    const clear = new Set(roomLinks)
    if (!clear.size) return
    for (const l of clear) declinedRoomsRef.current.add(foldName(l.equip))
    bulk(links.map(l => {
      if (!clear.has(l)) return l
      const next = { ...l }
      delete next.room
      return next
    }), `Cleared the room of ${plural(clear.size, 'camera')}${where}. Save to keep this.`)
  }

  const linkFilters: [Filter, string, number][] = [
    ['all', 'All', scoped.length],
    ['linked', 'Linked', tabLinks.length],
    ['unlinked', 'Not linked', unlinked.length],
    ['suggested', 'Suggested', autoMatches.length],
    ...(mode === 'cctv' ? [['noroom', 'No room', camsWithoutRoom] as [Filter, string, number]] : []),
    ['problems', 'Problems', problemCount],
  ]
  const tabs: { id: Mode; label: string; icon: string; count: string; tip: string }[] = [
    { id: 'equip', label: 'Equipment', icon: 'bxs-cog', count: `${equipLinkedCount}/${equipRows.length}`, tip: 'Linked of all FIN equipment' },
    { id: 'cctv', label: 'CCTV', icon: 'bxs-cctv', count: `${cctvLinkedCount}/${cctvRows.length}`, tip: 'Linked of all FIN cameras' },
    { id: 'space', label: 'Spaces', icon: 'bxs-grid', count: String(spaceLinks.length), tip: 'Rooms added for the heatmap' },
  ]
  const listTitle = mode === 'space' ? 'Heatmap rooms' : mode === 'cctv' ? 'Camera links' : 'Equipment links'
  const stats: [string, number, string?][] = mode === 'space'
    ? [['Added', addedCount, 'accent'], ['Not added', openCount], ['Not in model', missingSpaces.length, missingSpaces.length ? 'bad' : undefined]]
    : [
        ['Linked', tabLinks.length, 'accent'],
        ['Not linked', unlinked.length],
        ['Suggested', autoMatches.length],
        ...(mode === 'cctv' ? [['No room', camsWithoutRoom] as [string, number]] : []),
        ['Problems', problemCount, problemCount ? 'bad' : undefined],
      ]

  const roomPick = (row: Row) => picks[`room:${row.key}`] ?? ''

  const renderGroup = (key: string, cols: number, body: ReactNode[]) => {
    const lv = levels.find(l => l.key === key)
    const open = !collapsed.has(key)
    const summary = !lv ? '' : mode === 'space'
      ? `${lv.done} of ${plural(lv.total, 'room')} added${!key && !elements ? ' · Scan to read their level' : ''}`
      : `${lv.done} of ${lv.total} linked`
    return (
      <Fragment key={`level:${key}`}>
        {showLevelHeads && (
          <tr className="al-level-row">
            <td colSpan={cols}>
              <button className="al-level-head" onClick={() => toggleLevel(key)} aria-expanded={open}>
                <i className={`bx bx-chevron-${open ? 'down' : 'right'}`} aria-hidden="true"></i>
                <span className="al-level-name">{levelLabel(key)}</span>
                <span className="al-sub">{summary}</span>
              </button>
            </td>
          </tr>
        )}
        {(open || !showLevelHeads) && body}
      </Fragment>
    )
  }

  const renderPicker = (row: Row) => {
    const type = isCctvRow(row) ? 'CCTV' : row.link?.type || (row.eq ? defaultType(row.eq, nameWords) : '')
    const words = typeWords(type)
    const onlyType = words.length > 0 && !pickerAll
    const here = levelRank(rowLevel(row))
    const q = pickerQuery.trim().toLowerCase()
    const pool = prepared.filter(p => !onlyType || words.some(w => p.hay.includes(` ${w} `)))
    const hits = pool
      .filter(p => !q || `${p.el.name} ${p.el.objectType} ${p.el.guid} ${p.el.level ?? ''} ${p.el.modelName}`.toLowerCase().includes(q))
      .map(p => ({ el: p.el, same: !Number.isNaN(here) && levelRank(p.el.level ?? '') === here, users: (linkedBy.get(p.el.guid) ?? []).filter(n => n !== row.link?.equip) }))
      .sort((a, b) => Number(b.same) - Number(a.same) || Number(!!a.users.length) - Number(!!b.users.length)
        || a.el.name.localeCompare(b.el.name, undefined, { numeric: true }))
    const typeName = type === 'CCTV' ? 'cameras' : `${type} elements`
    const pasted = isGuid(pickerQuery.trim()) && !byGuid.has(pickerQuery.trim()) ? pickerQuery.trim() : null
    return (
      <div className="al-picker">
        <div className="al-picker-head">
          <input
            autoFocus
            className="al-search"
            placeholder="Search by name or GlobalId"
            value={pickerQuery}
            onChange={e => setPickerQuery(e.target.value)}
          />
          {words.length > 0 && (
            <label className="al-picker-only">
              <input type="checkbox" checked={!pickerAll} onChange={() => setPickerAll(!pickerAll)} />
              Only {typeName}
            </label>
          )}
          <span className="al-sub">
            {hits.length > PICKER_LIMIT ? `First ${PICKER_LIMIT} of ${hits.length.toLocaleString()}. Type to narrow.` : `${hits.length.toLocaleString()} found`}
            {!Number.isNaN(here) ? ` · ${levelLabel(rowLevel(row))} first` : ''}
          </span>
          <button className="ds-btn ds-btn-secondary al-small" onClick={() => setPickerFor(null)}>Close</button>
        </div>
        <div className="al-picker-list">
          {hits.slice(0, PICKER_LIMIT).map(h => (
            <button key={h.el.guid} className="al-option" onClick={() => linkRow(row, h.el.guid)}
              title={`${h.el.guid}${h.users.length ? `\nAlready linked to ${h.users.join(', ')}` : ''}`}>
              <span className="al-option-name">{elementLabel(h.el)}</span>
              <span className="al-sub">
                {[h.el.level, h.same ? 'same level' : null, fileLabel(h.el.modelName)].filter(Boolean).join(' · ')}
              </span>
              {h.users.length > 0 && <span className="al-option-used">In use by {h.users.join(', ')}</span>}
            </button>
          ))}
          {pasted && (
            <button className="al-option" onClick={() => linkRow(row, pasted)}>
              <span className="al-option-name">Use GlobalId {pasted}</span>
              <span className="al-sub">Not among the elements read from the model; it is checked against the models after linking</span>
            </button>
          )}
          {!hits.length && !pasted && (
            <div className="al-sub al-empty">
              {onlyType ? `No ${typeName} match. Untick Only ${typeName} to search every element.` : 'No element matches.'}
            </div>
          )}
        </div>
      </div>
    )
  }

  const renderServedRooms = (row: Row, roomGuid: string | null) => {
    const guids = row.link?.servedRoomGuids ?? []
    const canAdd = roomGuid && roomsByGuid.has(roomGuid) && !guids.includes(roomGuid)
    return (
      <div className="al-picker">
        <div className="al-picker-head">
          <strong>Rooms served</strong>
          {spaceLinks.length > 0 ? (
            <>
              <input autoFocus className="al-search" list="al-rooms" aria-label="Room to add"
                placeholder="Room name or GlobalId" value={roomPick(row)}
                onChange={e => setPicks(prev => ({ ...prev, [`room:${row.key}`]: e.target.value }))} />
              <button className="ds-btn ds-btn-secondary al-small" disabled={!canAdd}
                onClick={() => canAdd && setServedRooms(row, [...guids, roomGuid])}>Add room</button>
            </>
          ) : <span className="al-sub">Add rooms in Spaces first</span>}
        </div>
        {guids.length > 0 ? (
          <ul>
            {guids.map(guid => {
              const room = roomsByGuid.get(guid)
              const name = room?.equip ?? guid
              return (
                <li key={guid}>
                  <span>{name}{room?.level ? ` · ${room.level}` : ''}</span>{' '}
                  <ConfirmButton className="ds-btn ds-btn-secondary al-small" aria-label={`Remove room ${name}`}
                    question="Remove this room?" confirmLabel="Remove"
                    onConfirm={() => setServedRooms(row, guids.filter(item => item !== guid))}>Remove</ConfirmButton>
                </li>
              )
            })}
          </ul>
        ) : <span className="al-sub">No rooms assigned</span>}
      </div>
    )
  }

  const clipLabel = (clip: string) => clipFiles.listed && !clipFiles.names.includes(clip) ? `${clip} (not in the folder)` : clip

  const renderLinkRow = (row: Row) => {
    const st = statuses.get(row)!
    const sugg = suggestions.get(row.key) ?? []
    const roomGuid = pickedRoom(roomPick(row))
    const shared = row.link ? (linkedBy.get(row.link.guid) ?? []).filter(n => n !== row.link?.equip) : []
    const linkedEl = row.link ? byGuid.get(row.link.guid) : undefined
    const picking = pickerFor === row.key
    const editingRooms = mode === 'equip' && !!row.link && roomsFor === row.key
    return (
      <Fragment key={`${row.key}:${row.link?.guid ?? ''}`}>
        <tr className={picking ? 'al-row-picking' : undefined}>
          <td>
            <div className="al-name">{row.eq?.name ?? row.link?.equip}</div>
            <div className="al-sub">{[showLevelHeads ? null : row.eq?.floor, row.eq?.type && row.eq.type !== 'other' ? row.eq.type : null].filter(Boolean).join(' · ')}</div>
          </td>
          <td>
            {row.link
              ? <input className="al-type" list="al-types" value={row.link.type} onChange={e => setType(row, e.target.value)} />
              : <span className="al-sub">{isCctvRow(row) ? 'CCTV' : row.eq ? defaultType(row.eq, nameWords) : ''}</span>}
          </td>
          <td>
            {row.link ? (
              <div className="al-linked">
                <div>
                  <div>{linkedEl ? elementLabel(linkedEl) : row.link.element || '—'}</div>
                  <div className="al-sub">{[linkedEl?.level, linkedEl ? fileLabel(linkedEl.modelName) : null].filter(Boolean).join(' · ')}</div>
                  <code className="al-guid">{row.link.guid}</code>
                  {shared.length > 0 && <div className="al-option-used">Also linked to {shared.join(', ')}</div>}
                </div>
                {!picking && (
                  <button className="ds-btn ds-btn-secondary al-small" onClick={() => openPicker(row)} disabled={!prepared.length}>Change</button>
                )}
              </div>
            ) : (
              <div className="al-pick">
                {sugg.map(s => {
                  const el = byGuid.get(s.guid)
                  return (
                    <button key={s.guid} className="al-chip" onClick={() => linkRow(row, s.guid)}
                      title={`${s.reason}\n${s.guid}${linkedBy.has(s.guid) ? `\nAlready linked to ${linkedBy.get(s.guid)!.join(', ')}` : ''}`}>
                      <b>{pct(s.score)}</b> {el ? elementLabel(el) : s.guid}
                      <span className="al-sub">{[el?.level, el ? fileLabel(el.modelName) : null, linkedBy.has(s.guid) ? 'in use' : null].filter(Boolean).join(' · ')}</span>
                    </button>
                  )
                })}
                {!sugg.length && <span className="al-sub">{prepared.length ? 'No match found in the model' : 'Waiting for the model'}</span>}
                {!picking && (
                  <button className="ds-btn ds-btn-secondary al-small al-choose" onClick={() => openPicker(row)} disabled={!prepared.length}>
                    {sugg.length ? 'Choose another…' : 'Choose element…'}
                  </button>
                )}
              </div>
            )}
          </td>
          {mode === 'cctv' && (
            <td>
              {row.link?.room ? (
                <div>
                  <div>{roomName(row.link.room) ?? 'Not in Spaces'}</div>
                  {autoRooms.has(row.key) && <div className="al-sub al-auto">Found from the model</div>}
                  <code className="al-guid">{row.link.room}</code>
                  <span className="al-clear-room">
                    <ConfirmButton className="ds-btn ds-btn-secondary al-small" question="Clear this room?" confirmLabel="Clear"
                      onConfirm={() => setRoom(row, null)}>Clear room</ConfirmButton>
                  </span>
                </div>
              ) : row.link ? (
                spaceLinks.length ? (
                  <span className="al-search-row">
                    <input list="al-rooms" placeholder="Room name or GlobalId" value={roomPick(row)}
                      onChange={e => setPicks(prev => ({ ...prev, [`room:${row.key}`]: e.target.value }))} />
                    <button className="ds-btn ds-btn-secondary al-small" disabled={!roomGuid} onClick={() => roomGuid && setRoom(row, roomGuid)}>Set</button>
                  </span>
                ) : <span className="al-sub">Add rooms in Spaces first</span>
              ) : <span className="al-sub">Link the camera first</span>}
            </td>
          )}
          {mode === 'cctv' && (
            <td>
              {row.link ? (
                <select className="al-clip" title={row.link.clip && clipLabel(row.link.clip)} value={row.link.clip ?? ''} onChange={e => setClip(row, e.target.value)} aria-label={`Footage of ${row.link.equip}`}>
                  <option value="">{defaultClip(row.link.equip)} (in order)</option>
                  {clipOptions.map(c => <option key={c} value={c}>{clipLabel(c)}</option>)}
                  <option value="none">None</option>
                </select>
              ) : <span className="al-sub">Link the camera first</span>}
            </td>
          )}
          {mode === 'cctv' && (
            <td>
              {row.link ? (
                <span className="al-search-row">
                  <button type="button" className="ds-btn ds-btn-secondary al-small" onClick={() => saveCamView(row)}>
                    {row.link.view ? 'Update view' : 'Save this view'}
                  </button>
                  {row.link.view && (
                    <ConfirmButton className="ds-btn ds-btn-secondary al-small" question="Clear the saved view?" confirmLabel="Clear"
                      onConfirm={() => setCamView(row, null)}>Clear</ConfirmButton>
                  )}
                </span>
              ) : <span className="al-sub">Link the camera first</span>}
            </td>
          )}
          <td>
            <span className={`al-status al-${st.tone}`} title={autoKeys.get(row.key)}>{st.text}</span>
            {row.renamedFrom && (
              <button className="ds-btn ds-btn-secondary al-small" onClick={() => followRename(row)}>Use new name</button>
            )}
          </td>
          <td className="al-row-actions">
            {mode === 'equip' && row.link && (
              <button className="ds-btn ds-btn-secondary al-small" aria-expanded={editingRooms} onClick={() => {
                setPickerFor(null)
                setRoomsFor(editingRooms ? null : row.key)
              }}>Rooms served{row.link.servedRoomGuids?.length ? ` (${row.link.servedRoomGuids.length})` : ''}</button>
            )}
            {row.link && (
              <ConfirmButton className="ds-btn ds-btn-secondary al-small" question={`Unlink ${row.link.equip}?`} confirmLabel="Unlink"
                onConfirm={() => unlink(row)}>Unlink</ConfirmButton>
            )}
          </td>
        </tr>
        {picking && (
          <tr className="al-picker-row">
            <td colSpan={mode === 'cctv' ? 8 : 5}>{renderPicker(row)}</td>
          </tr>
        )}
        {editingRooms && (
          <tr className="al-picker-row">
            <td colSpan={5}>{renderServedRooms(row, roomGuid)}</td>
          </tr>
        )}
      </Fragment>
    )
  }

  const renderFinPick = ({ guid, reading }: RoomSourcePicker) => {
    const q = finQuery.trim().toLowerCase()
    const allowKpi = reading === 'shared' || reading === 'energy'
    const kinds = reading === 'energy' ? ['kpi'] as const
      : allowKpi ? ['all', 'sensor', 'equip', 'kpi'] as const : ['all', 'sensor', 'equip'] as const
    const kpiRows = (excluded || []).flatMap(eq => (eq.points || []).map(p => ({
      name: (p.navName || '').trim(),
      parent: eq.name,
      finId: p.id,
    }))).filter(p => p.name)
    const seen = new Set<string>()
    const kpis = kpiRows.filter(p => {
      const key = p.name.toUpperCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    const equipOn = reading !== 'energy' && finKind !== 'kpi'
    const equipHits = equipOn ? finList.filter(eq => !eq.cctv && (finKind === 'all' || (finKind === 'sensor' ? sensorEq(eq) : !sensorEq(eq))))
      .filter(eq => !q || `${eq.name} ${eq.type || ''} ${eq.floor || ''}`.toLowerCase().includes(q)) : []
    const kpiHits = allowKpi && (finKind === 'all' || finKind === 'kpi')
      ? kpis.filter(p => !q || `${p.name} ${p.parent}`.toLowerCase().includes(q)) : []
    const rows = [
      ...equipHits.map(eq => ({
        key: eq.finId || eq.name,
        name: eq.name,
        finId: eq.finId,
        sub: [sensorEq(eq) ? 'Sensor' : 'Equipment', eq.floor, eq.type && eq.type !== 'other' ? eq.type : null].filter(Boolean).join(' · '),
      })),
      ...kpiHits.map(p => ({
        key: `kpi:${p.finId || p.name}`,
        name: p.name,
        finId: p.finId,
        sub: ['KPI', p.parent].filter(Boolean).join(' · '),
      })),
    ].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    return (
      <div className="al-picker">
        <div className="al-picker-head">
          <input autoFocus className="al-search" placeholder={reading === 'energy' ? 'Search FIN energy KPIs' : 'Search FIN sources'} value={finQuery} onChange={e => setFinQuery(e.target.value)} />
          <div className="al-filters">
            {kinds.map(id => (
              <button key={id} type="button" className={`ds-toggle-btn ${finKind === id ? 'active' : ''}`} onClick={() => setFinKind(id)}>
                {id === 'all' ? 'All' : id === 'sensor' ? 'Sensors' : id === 'equip' ? 'Equipment' : 'KPI'}
              </button>
            ))}
          </div>
          <span className="al-sub">{rows.length > 80 ? `First 80 of ${rows.length.toLocaleString()}` : `${rows.length.toLocaleString()} found`}</span>
          <button type="button" className="ds-btn ds-btn-secondary al-small" onClick={() => setFinFor(null)}>Close</button>
        </div>
        <div className="al-picker-list">
          {rows.slice(0, 80).map(row => (
            <button key={row.key} type="button" className="al-option" onClick={() => {
              if (guid) setRoomSource(guid, reading, row.name, row.finId)
              else setBatchSource({ name: row.name, finId: row.finId })
              setFinFor(null)
            }}>
              <span className="al-option-name">{row.name}</span>
              <span className="al-sub">{row.sub}</span>
            </button>
          ))}
          {!rows.length && <div className="al-sub al-empty">{finConnected ? 'Nothing in FIN matches.' : 'FIN is not connected.'}</div>}
        </div>
      </div>
    )
  }

  const roomSourceInput = (link: AssetLink, reading: RoomSource, label: string, name: string) => {
    const picking = finFor?.guid === link.guid && finFor.reading === reading
    const inputLabel = `${label} for ${name}`
    return (
      <div className="al-search-row">
        <input className="al-search" aria-label={inputLabel}
          list={reading === 'shared' ? 'al-fin-names' : undefined}
          placeholder={reading === 'shared' ? 'FIN source' : 'Use shared source'}
          value={reading === 'shared' ? link.equip : link.heatSources?.[reading] ?? ''}
          onChange={e => setRoomSource(link.guid, reading, e.target.value)} />
        <button type="button" className="ds-btn ds-btn-secondary al-small" aria-label={`Choose ${inputLabel}`}
          aria-expanded={picking} onClick={() => openSourcePicker(link.guid, reading)}>
          {picking ? 'Close' : 'Choose'}
        </button>
      </div>
    )
  }

  const renderSpaceRow = (row: SpaceRow) => {
    const st = spaceStatuses.get(row)!
    const picking = finFor?.guid === row.guid
    const modelName = row.el ? spaceLabel(row.el) : ''
    const named = (row.link?.element || '').trim()
    return (
      <Fragment key={row.guid}>
        <tr className={picking ? 'al-row-picking' : undefined}>
          <td className="al-space-select">
            <input type="checkbox" aria-label={`Select ${row.label}`} checked={selectedSpaces.has(row.guid)}
              onChange={e => selectSpaces([row.guid], e.target.checked)} />
          </td>
          <td>
            {row.link ? (
              <input
                className="al-search"
                aria-label={`Name of ${modelName || row.label}`}
                value={row.link.element ?? row.label}
                placeholder={modelName || 'Name on the heat map'}
                onChange={e => setSpaceName(row.guid, e.target.value)}
              />
            ) : (
              <div className="al-name">{row.label}</div>
            )}
            <code className="al-guid">{row.guid}</code>
            {modelName && named && named !== modelName && <div className="al-sub">Model: {modelName}</div>}
            {row.el?.modelName && <div className="al-sub">{row.el.modelName}</div>}
          </td>
          <td>
            {row.link ? (
              <div className="al-room-sources">
                {roomSourceInput(row.link, 'shared', 'Shared source', row.label)}
                <button type="button" className="ds-btn ds-btn-secondary al-small al-choose"
                  aria-label={`Separate readings for ${row.label}`} aria-expanded={separateRoom === row.guid}
                  onClick={() => {
                    setSeparateRoom(separateRoom === row.guid ? null : row.guid)
                    if (picking) setFinFor(null)
                  }}>
                  Separate readings{row.link.heatSources ? ` (${Object.keys(row.link.heatSources).length})` : ''}
                </button>
                {separateRoom === row.guid && (
                  <div className="al-room-readings">
                    {ROOM_READINGS.map(([reading, title]) => (
                      <div key={reading} className="al-room-reading">
                        <span>{title}</span>
                        {roomSourceInput(row.link!, reading, `${title} source`, row.label)}
                      </div>
                    ))}
                    {row.link.heatSources && (
                      <button type="button" className="ds-btn ds-btn-secondary al-small al-choose" onClick={() => {
                        setFinFor(null)
                        setLinks(prev => prev.map(l => l.kind === 'space' && l.guid === row.guid ? { ...l, heatSources: undefined } : l))
                      }}>Use shared source for all</button>
                    )}
                  </div>
                )}
              </div>
            ) : null}
          </td>
          <td><span className={`al-status al-${st.tone}`}>{st.text}</span></td>
          <td className="al-row-actions">
            {row.link
              ? <ConfirmButton className="ds-btn ds-btn-secondary al-small" question="Remove this room?" confirmLabel="Remove"
                  onConfirm={() => unlinkSpace(row.guid)}>Remove</ConfirmButton>
              : <button className="ds-btn ds-btn-secondary al-small" disabled={!row.el} onClick={() => row.el && addSpace(row.el)}>Add</button>}
          </td>
        </tr>
        {picking && finFor && (
          <tr className="al-picker-row">
            <td colSpan={5}>{renderFinPick(finFor)}</td>
          </tr>
        )}
      </Fragment>
    )
  }

  return (
    <>
      {createPortal(
        <div className="dashboard-settings-overlay">
          <div className="dashboard-settings-modal asset-links-modal">
            <div className="dashboard-settings-header">
              <h2>
                <i className="bx bx-link" style={{ marginRight: '8px' }}></i>
                Model Links
              </h2>
              <button className="ds-close-btn" onClick={requestClose} aria-label="Close">×</button>
            </div>

            <div className="dashboard-settings-tabs al-tabs" role="tablist" aria-label="Model Links">
              {tabs.map(tab => (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={!modelView && mode === tab.id}
                  className={`ds-tab ${!modelView && mode === tab.id ? 'active' : ''}`}
                  onClick={() => {
                    if (modelView) bodyRef.current?.scrollTo({ top: 0 })
                    setModelView(false)
                    switchMode(tab.id)
                  }}
                  title={tab.tip}
                >
                  <i className={`bx ${tab.icon}`} aria-hidden="true" />
                  {tab.label}
                  <span className="al-count">{tab.count}</span>
                </button>
              ))}
              <button
                role="tab"
                aria-selected={modelView}
                className={`ds-tab ${modelView ? 'active' : ''}`}
                onClick={() => {
                  if (!modelView) bodyRef.current?.scrollTo({ top: 0 })
                  setModelView(true)
                }}
                title="Every element of the loaded models, to export as CSV or JSON"
              >
                <i className="bx bxs-data" aria-hidden="true" />
                Model
                <span className="al-count">{modelCount}</span>
              </button>
            </div>

            <div className="dashboard-settings-body" ref={bodyRef} onScroll={e => setShowTop(e.currentTarget.scrollTop > 400)}>
              {modelView ? <ModelElementsPanel engineRef={engineRef} projectName={projectName} /> : <>
              <p className="ds-hint al-hint">{HINTS[mode]}</p>

              <section className="al-mt-card al-mt-summary al-summary">
                <div className="al-mt-summary-top">
                  <div className="al-mt-stats al-stats">
                    {stats.map(([label, value, tone]) => (
                      <div key={label} className="info-stat">
                        <span className="info-stat-label">{label}</span>
                        <span className={`info-stat-value ${tone ?? ''}`}>{value.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                  <div className="al-sources">
                    {mode !== 'space' ? (
                      <span className="al-source">
                        <i className={`bx bx-broadcast ${finConnected ? 'al-on' : ''}`} aria-hidden="true" />
                        <span className="al-source-text">
                          {finConnected
                            ? readingFin ? 'FIN: reading equipment…' : `FIN: ${plural(rows.filter(r => r.eq).length, thing.one, thing.many)}`
                            : 'FIN is not connected. Connect to list its equipment; links can still be imported and edited.'}
                        </span>
                        {finConnected && (
                          <button type="button" className="al-mt-link" onClick={reloadFin} disabled={loadingFin}>
                            {loadingFin ? 'Loading…' : 'Reload FIN'}
                          </button>
                        )}
                      </span>
                    ) : (
                      <span className="al-source">
                        <i className="bx bxs-thermometer al-on" aria-hidden="true" />
                        <span className="al-source-text">{plural(spaceLinks.length, 'room')} added for the heatmap</span>
                      </span>
                    )}
                    <span className="al-source">
                      <i className="bx bxs-cube al-on" aria-hidden="true" />
                      <span className="al-source-text">{scanText}</span>
                      <button type="button" className="al-mt-link" onClick={rescan} disabled={scan.state === 'scanning' || loadingModels}>
                        {scan.state === 'scanning' ? 'Reading…' : mode === 'space' && !elements ? 'Scan' : 'Rescan'}
                      </button>
                    </span>
                  </div>
                </div>

                {mode === 'cctv' && (
                  <div className="al-card-row">
                    <span className="al-card-row-label">Dashboard shows</span>
                    <div className="al-seg" role="radiogroup" aria-label="Cameras the dashboard shows">
                      <button type="button" role="radio" aria-checked={cameraSource === 'fin'} className={cameraSource === 'fin' ? 'active' : ''} onClick={() => setCameraSource('fin')}>
                        FIN cameras linked here ({cctvLinkedCount})
                      </button>
                      <button type="button" role="radio" aria-checked={cameraSource === 'model'} className={cameraSource === 'model' ? 'active' : ''} onClick={() => setCameraSource('model')}>
                        Every camera in the model
                      </button>
                    </div>
                    <span className="al-sub">
                      {cameraSource === 'fin'
                        ? 'Only the cameras linked below appear in Security: in the camera grid, on the model and in the counts.'
                        : 'Every CCTV camera in the loaded model appears, whether FIN has it or not.'}
                    </span>
                  </div>
                )}

                {mode === 'space' && (
                  <div className="al-card-row al-models">
                    <div className="al-models-head">
                      <span className="al-card-row-label">Models</span>
                      {modelChoices.length > 1 && (
                        <button type="button" className="al-mt-link" onClick={() => applySpacePick(allModelsPicked ? [] : modelChoices.map(m => m.key))}>
                          {allModelsPicked ? 'Untick all' : 'Tick all'}
                        </button>
                      )}
                    </div>
                    {modelChoices.length ? modelChoices.map(m => {
                      const pending = openByModel.get(m.name) ?? []
                      const inFile = [...new Set([...(savedByModel[m.key] ?? []), ...(addedByModel.get(m.name) ?? [])])]
                      return (
                        <div key={m.key} className="al-model">
                          <label>
                            <input
                              type="checkbox"
                              checked={pickedKeys.includes(m.key)}
                              onChange={() => applySpacePick(
                                pickedKeys.includes(m.key) ? pickedKeys.filter(k => k !== m.key) : [...pickedKeys, m.key],
                              )}
                            />
                            <i className="bx bxs-cube" aria-hidden="true" />
                            {fileLabel(m.name)}
                          </label>
                          <span className="al-model-actions">
                          {pickedKeys.includes(m.key) && (
                            <button
                              type="button"
                              className="al-mt-link"
                              disabled={!pending.length || scan.state === 'scanning'}
                              title="Adds the rooms of this file that are not added yet"
                              onClick={() => addSpaces(pending)}
                            >
                              Add rooms ({pending.length})
                            </button>
                          )}
                          {inFile.length > 0 && (
                            <button
                              type="button"
                              className="al-mt-link"
                              title="Removes the added rooms that are in this file"
                              onClick={() => askConfirm({
                                title: `Remove ${plural(inFile.length, 'room')} of ${fileLabel(m.name)}?`,
                                message: `They are taken off the heatmap. ${KEPT_ON_SAVE}`,
                                confirmLabel: `Remove ${plural(inFile.length, 'room')}`,
                                onConfirm: () => removeSpaces(inFile, ` from ${fileLabel(m.name)}`),
                              })}
                            >
                              Remove rooms ({inFile.length})
                            </button>
                          )}
                          </span>
                        </div>
                      )
                    }) : <span className="al-sub">No model is loaded.</span>}
                  </div>
                )}

                <div className="al-mt-tiles">
                  {mode !== 'space' ? (
                    <div className="al-mt-tile">
                      <span className="al-mt-tile-icon"><i className="bx bxs-magic-wand" aria-hidden="true" /></span>
                      <span className="al-mt-tile-text">
                        <span className="al-mt-tile-title">Suggested links</span>
                        <span className="al-mt-tile-detail">
                          {autoMatches.length
                            ? `${plural(autoMatches.length, thing.one, thing.many)} match at ${pct(AUTO_MIN)} or more`
                            : `Nothing unlinked matches at ${pct(AUTO_MIN)} or more`}
                        </span>
                      </span>
                      <span className="al-mt-tile-actions">
                        {mode === 'cctv' && (
                          <button
                            type="button"
                            className="al-mt-btn"
                            onClick={findRooms}
                            disabled={!camsWithoutRoom || !spaceLinks.length || findingRooms || loadingModels}
                            title={spaceLinks.length
                              ? 'Sets the room of every linked camera that has none, from where it sits in the model'
                              : 'Add rooms in the Spaces tab first'}
                          >
                            <i className={`bx ${findingRooms ? 'bx-loader-alt bx-spin' : 'bx-door-open'}`} aria-hidden="true" />
                            {findingRooms ? 'Finding rooms…' : `Find rooms (${camsWithoutRoom})`}
                          </button>
                        )}
                        <button type="button" className="al-mt-btn" disabled={!autoMatches.length}
                          title={`Lists the ${thing.many} that Link all would link`}
                          onClick={() => {
                            setFilter('suggested')
                            listRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
                          }}>
                          <i className="bx bx-list-check" aria-hidden="true" />
                          Review
                        </button>
                        <button type="button" className="al-mt-btn al-mt-btn-primary" onClick={linkAll} disabled={!autoMatches.length}
                          title={`Links every unlinked ${thing.one} to its best suggestion of ${pct(AUTO_MIN)} or more`}>
                          <i className="bx bx-link" aria-hidden="true" />
                          Link all ({autoMatches.length})
                        </button>
                      </span>
                    </div>
                  ) : (
                    <div className="al-mt-tile">
                      <span className="al-mt-tile-icon"><i className="bx bxs-grid" aria-hidden="true" /></span>
                      <span className="al-mt-tile-text">
                        <span className="al-mt-tile-title">Rooms from the ticked models</span>
                        <span className="al-mt-tile-detail">{openCount ? `${plural(openCount, 'room')} not added yet` : 'Every room read is added'}</span>
                      </span>
                      <span className="al-mt-tile-actions">
                        <button
                          type="button"
                          className="al-mt-btn al-mt-btn-primary"
                          onClick={() => addSpaces(scopedSpaces.flatMap(r => r.el && !r.link ? [r.el] : []), where)}
                          disabled={!openCount || scan.state === 'scanning'}
                          title="Adds every room read from the ticked models. Rooms already added keep their names."
                        >
                          <i className="bx bx-plus" aria-hidden="true" />
                          Add all rooms ({openCount})
                        </button>
                      </span>
                    </div>
                  )}
                  <div className="al-mt-tile">
                    <span className="al-mt-tile-icon"><i className="bx bx-transfer-alt" aria-hidden="true" /></span>
                    <span className="al-mt-tile-text">
                      <span className="al-mt-tile-title">Import or export</span>
                      <span className="al-mt-tile-detail">CSV or JSON</span>
                    </span>
                    <span className="al-mt-tile-actions">
                      <button type="button" className={`al-mt-btn ${importText !== null ? 'active' : ''}`} aria-expanded={importText !== null}
                        onClick={() => {
                          setImportText(importText === null ? '' : null)
                          setImportFile(null)
                        }}>
                        <i className="bx bx-upload" aria-hidden="true" />
                        {importText === null ? 'Import' : 'Close import'}
                      </button>
                      <div className="al-export" ref={exportMenu}>
                        <button type="button" className="al-mt-btn" onClick={() => downloadCsv(tabCsv, tabFile)} disabled={!tabCsv.length}>
                          <i className="bx bx-download" aria-hidden="true" />
                          Export CSV
                        </button>
                        <button
                          type="button"
                          className="al-mt-btn al-export-more"
                          onClick={() => setExportOpen(open => !open)}
                          disabled={!links.length}
                          aria-haspopup="menu"
                          aria-expanded={exportOpen}
                          aria-label="More exports"
                          title="Export all, or equipment, cameras, or rooms on their own"
                        >
                          <i className="bx bx-chevron-down" aria-hidden="true" />
                        </button>
                        {exportOpen && (
                          <div className="al-export-menu" role="menu">
                            <button role="menuitem" disabled={!links.length} onClick={() => downloadCsv(links, 'model-links')}>All ({links.length})</button>
                            <button role="menuitem" disabled={!equipCsv.length} onClick={() => downloadCsv(equipCsv, 'equipment')}>Equipment ({equipCsv.length})</button>
                            <button role="menuitem" disabled={!cameraCsv.length} onClick={() => downloadCsv(cameraCsv, 'cctv')}>CCTV ({cameraCsv.length})</button>
                            <button role="menuitem" disabled={!roomCsv.length} onClick={() => downloadCsv(roomCsv, 'spaces')}>Spaces ({roomCsv.length})</button>
                          </div>
                        )}
                      </div>
                    </span>
                  </div>
                </div>

                {importText !== null && (
                  <div className="al-import">
                    <textarea
                      value={importText}
                      onChange={e => setImportText(e.target.value)}
                      placeholder={mode === 'space'
                        ? 'CSV or JSON: equip,guid,kind,element,level,temperatureSource,humiditySource,co2Source,energySource'
                        : 'CSV or JSON: equip,guid,type,finId,element,kind,room,level,clip'}
                    />
                    <div className="al-import-row">
                      <span className="al-group">
                        <label className="al-mt-btn al-file">
                          <i className="bx bx-file" aria-hidden="true" />
                          Choose file
                          <input type="file" accept=".csv,.json,.txt" onChange={e => readFile(e.target.files?.[0])} />
                        </label>
                        <span className="al-sub">{importFile ?? 'CSV, JSON or text. Or paste above.'}</span>
                      </span>
                      <button type="button" className="al-mt-btn al-mt-btn-primary" onClick={doImport} disabled={!importText.trim()}>Add to links</button>
                    </div>
                  </div>
                )}
              </section>

              {mode !== 'space' && (tabAuto > 0 || tabAutoRooms > 0) && (
                <p className="al-banner">
                  <b>{bannerHead}</b>{' '}
                  Check what is marked in blue, and use Change or the room box on anything wrong. Nothing is kept until you Save.
                  {canUndo && (undo?.auto?.length || undo?.rooms?.length) ? <button className="al-undo" onClick={undoBulk}>Undo</button> : null}
                </p>
              )}
              {notice && (
                <p className="al-notice">
                  {notice}
                  {canUndo && <button className="al-undo" onClick={undoBulk}>Undo</button>}
                </p>
              )}
              {error && <p className="al-error">{error}</p>}

              <section className="al-mt-card al-list" ref={listRef}>
                <header className="al-mt-head">
                  <i className={`bx ${mode === 'space' ? 'bxs-grid' : mode === 'cctv' ? 'bxs-cctv' : 'bxs-cog'} al-mt-head-icon`} aria-hidden="true" />
                  <span className="al-mt-head-title">{listTitle}</span>
                  <span className="al-mt-head-tools">
                    {levels.length > 1 && (
                      <select className="al-level" value={levelKey} onChange={e => setLevel(e.target.value)} aria-label="Level"
                        title="Shows one level. The counts and the buttons below then work on that level only.">
                        <option value={ALL_LEVELS}>All levels ({levels.length})</option>
                        {levels.map(l => (
                          <option key={`opt:${l.key}`} value={l.key}>{levelLabel(l.key)} · {l.done}/{l.total}</option>
                        ))}
                      </select>
                    )}
                    {levels.length > 1 && levelKey === ALL_LEVELS && (
                      <button type="button" className="al-mt-link" onClick={() => setCollapsed(collapsed.size ? new Set() : new Set(levels.map(l => l.key)))}>
                        {collapsed.size ? 'Expand all' : 'Collapse all'}
                      </button>
                    )}
                    <span className="al-mt-search">
                      <i className="bx bx-search" aria-hidden="true" />
                      <input
                        placeholder={mode === 'space' ? 'Search rooms' : mode === 'cctv' ? 'Search cameras' : 'Search equipment'}
                        aria-label={mode === 'space' ? 'Search rooms' : mode === 'cctv' ? 'Search cameras' : 'Search equipment'}
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                      />
                    </span>
                  </span>
                </header>

                <div className="al-list-bar">
                  <div className="al-seg" role="group" aria-label="Show">
                    {(mode !== 'space' ? linkFilters : ([
                      ['all', 'All', spaceRows.length],
                      ['added', 'Added', addedCount],
                      ['open', 'Not added', openCount],
                    ] as [Filter, string, number][])).map(([id, text, count]) => (
                      <button key={id} type="button" aria-pressed={filter === id} className={filter === id ? 'active' : ''} onClick={() => setFilter(id)}>
                        {text}<span className="al-count">{count}</span>
                      </button>
                    ))}
                  </div>
                  <div className="al-list-actions">
                    {mode !== 'space' ? (
                      <>
                        <button type="button" className="al-mt-link" disabled={!tabLinks.length}
                          onClick={() => askConfirm({
                            title: `Unlink ${plural(tabLinks.length, thing.one, thing.many)}${where}?`,
                            message: `${mode === 'cctv' ? 'Each camera loses its model element, room, footage and saved view.' : 'Each one loses its model element and the rooms it serves.'} ${KEPT_ON_SAVE}`,
                            confirmLabel: `Unlink ${plural(tabLinks.length, thing.one, thing.many)}`,
                            onConfirm: unlinkAll,
                          })}
                          title={`Removes every ${thing.one} link ${scopeText}`}>
                          Unlink all {thing.many} ({tabLinks.length})
                        </button>
                        <button type="button" className="al-mt-link" disabled={!missingLinks.length}
                          onClick={() => askConfirm({
                            title: `Unlink ${plural(missingLinks.length, thing.one, thing.many)} not in the model?`,
                            message: `Their elements are not in any loaded model. ${KEPT_ON_SAVE}`,
                            confirmLabel: `Unlink ${plural(missingLinks.length, thing.one, thing.many)}`,
                            onConfirm: unlinkMissing,
                          })}
                          title="Removes the links whose element is not in any loaded model">
                          Unlink not in model ({missingLinks.length})
                        </button>
                        {mode === 'cctv' && (
                          <button type="button" className="al-mt-link" disabled={!roomLinks.length}
                            onClick={() => askConfirm({
                              title: `Clear the room of ${plural(roomLinks.length, 'camera')}${where}?`,
                              message: `The cameras stay linked. Only their rooms are cleared. ${KEPT_ON_SAVE}`,
                              confirmLabel: `Clear ${plural(roomLinks.length, 'room')}`,
                              onConfirm: clearRooms,
                            })}
                            title="Clears the room of every camera; the camera links stay">
                            Clear rooms ({roomLinks.length})
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <button type="button" className="al-mt-link" disabled={!addedSpaces.length}
                          onClick={() => askConfirm({
                            title: `Remove ${plural(addedSpaces.length, 'room')}${where}?`,
                            message: `They are taken off the heatmap. ${KEPT_ON_SAVE}`,
                            confirmLabel: `Remove ${plural(addedSpaces.length, 'room')}`,
                            onConfirm: () => removeSpaces(addedSpaces, where),
                          })}
                          title={`Removes every added room ${scopeText} from the heatmap`}>
                          Remove all rooms ({addedSpaces.length})
                        </button>
                        <button type="button" className="al-mt-link" disabled={!missingSpaces.length}
                          onClick={() => askConfirm({
                            title: `Remove ${plural(missingSpaces.length, 'room')} not in the model?`,
                            message: `These rooms are not in any loaded model. They are taken off the heatmap. ${KEPT_ON_SAVE}`,
                            confirmLabel: `Remove ${plural(missingSpaces.length, 'room')}`,
                            onConfirm: () => removeSpaces(missingSpaces, `${where} that are not in the loaded models`),
                          })}
                          title="Removes the rooms that are not in any loaded model">
                          Remove not in model ({missingSpaces.length})
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="al-manual">
                  <i className="bx bx-plus-circle" aria-hidden="true" />
                  <span className="al-sub">{mode === 'space' ? 'Add a room by GlobalId' : mode === 'cctv' ? 'Add a camera by GlobalId' : 'Add equipment by GlobalId'}</span>
                  <input
                    placeholder={mode === 'space' ? 'Heatmap name' : mode === 'cctv' ? 'Camera name' : 'Equipment name'}
                    aria-label={mode === 'space' ? 'Heatmap name' : mode === 'cctv' ? 'Camera name' : 'Equipment name'}
                    value={manualName}
                    onChange={e => setManualName(e.target.value)}
                  />
                  <input placeholder="IFC GlobalId" aria-label="IFC GlobalId" value={manualGuid} onChange={e => setManualGuid(e.target.value)} />
                  <button type="button" className="al-mt-btn" disabled={!manualName.trim() || !isGuid(manualGuid.trim())} onClick={mode === 'space' ? addManualSpace : addManualLink}>Add</button>
                </div>

                {mode === 'space' && selectedSpaceRows.length > 0 && (
                  <div className="al-room-batch">
                    <div className="al-group">
                      <span className="al-card-row-label">{plural(selectedSpaceRows.length, 'room')} selected</span>
                      <button type="button" className="al-mt-btn" aria-expanded={batchOpen}
                        onClick={() => {
                          setBatchOpen(!batchOpen)
                          setBatchSharedOnly(false)
                          setFinFor(null)
                        }}>Set sources ({selectedSpaceRows.length})</button>
                      <button type="button" className="al-mt-link" onClick={() => {
                        setSelectedSpaces(new Set())
                        setBatchOpen(false)
                        setFinFor(null)
                      }}>Clear selection</button>
                    </div>
                    {batchOpen && (
                      <div className="al-room-batch-fields">
                        <div className="al-group">
                          <select className="al-level" aria-label="Reading for selected rooms" value={batchReading} onChange={e => {
                            setBatchReading(e.target.value as RoomSource)
                            setBatchSource({ name: '' })
                            setBatchSharedOnly(false)
                            setFinFor(null)
                          }}>
                            <option value="shared">Shared source</option>
                            {ROOM_READINGS.map(([reading, label]) => <option key={reading} value={reading}>{label}</option>)}
                          </select>
                          <input className="al-search" placeholder="FIN source" aria-label="FIN source for selected rooms"
                            value={batchSource.name} onChange={e => setBatchSource({ name: e.target.value })} />
                          <button type="button" className="ds-btn ds-btn-secondary al-small"
                            aria-expanded={finFor?.guid === null} onClick={() => openSourcePicker(null, batchReading)}>Choose FIN source</button>
                          <button type="button" className="ds-btn ds-btn-primary al-small" disabled={!batchSource.name.trim()} onClick={() => {
                            const name = batchSource.name.trim()
                            const finId = batchReading === 'shared' ? batchSource.finId ?? sourceId(name) : undefined
                            updateSpaceSources(selectedSpaceRows,
                              link => withRoomSource(link, batchReading, name, finId, batchSharedOnly),
                              `Set the source for ${plural(selectedSpaceRows.length, 'room')}. Save to keep it.`)
                            setFinFor(null)
                          }}>Apply to selected rooms</button>
                        </div>
                        {batchReading === 'shared' && selectedSpaceRows.some(row => row.link?.heatSources) && (
                          <label className="al-picker-only">
                            <input type="checkbox" checked={batchSharedOnly} onChange={e => setBatchSharedOnly(e.target.checked)} />
                            Use this source for all readings
                          </label>
                        )}
                        {finFor?.guid === null && renderFinPick(finFor)}
                      </div>
                    )}
                  </div>
                )}

                {mode !== 'space' ? (
                  <table className={mode === 'cctv' ? 'al-table al-cams' : 'al-table'}>
                    <thead>
                      <tr>
                        <th>{mode === 'cctv' ? 'FIN camera' : 'FIN equipment'}</th>
                        <th>Type</th>
                        <th>Model element</th>
                        {mode === 'cctv' && <th>Room</th>}
                        {mode === 'cctv' && <th>Footage</th>}
                        {mode === 'cctv' && <th>View</th>}
                        <th>Status</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {groupRows(shown, rowLevel).map(g => renderGroup(g.key, mode === 'cctv' ? 8 : 5, g.rows.map(renderLinkRow)))}
                      {!shown.length && (
                        <tr><td colSpan={mode === 'cctv' ? 8 : 5} className="al-sub al-empty">
                          {rows.length
                            ? 'Nothing matches.'
                            : !finConnected
                              ? 'FIN is not connected. Connect to FIN, or import links.'
                              : readingFin
                                ? 'Reading equipment from FIN. The first read can take a few seconds.'
                                : !equipment.length
                                  ? 'FIN sent no equipment for this project. Press Reload FIN to ask again.'
                                  : mode === 'cctv'
                                    ? 'FIN has no cameras for this project. Add one by name and GlobalId, or import a list. A FIN camera is equipment with the cctv tag.'
                                    : 'FIN has no equipment outside the cameras for this project. Add one by name and GlobalId, or import a list.'}
                        </td></tr>
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="al-table">
                    <thead>
                      <tr>
                        <th className="al-space-select">
                          <input type="checkbox" aria-label="Select all listed rooms" checked={allListedSelected}
                            disabled={!listedSpaceGuids.length} onChange={e => selectSpaces(listedSpaceGuids, e.target.checked)} />
                        </th>
                        <th>Name</th>
                        <th>FIN sources</th>
                        <th>Status</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {groupRows(shownSpaces, spaceLevel).map(g => renderGroup(g.key, 5, g.rows.map(renderSpaceRow)))}
                      {!shownSpaces.length && (
                        <tr><td colSpan={5} className="al-sub al-empty">
                          {spaceRows.length
                            ? 'Nothing matches.'
                            : scan.state === 'scanning'
                              ? 'Reading rooms…'
                              : 'No rooms yet. Tick a model, then Scan. Or add a room by its GlobalId above.'}
                        </td></tr>
                      )}
                    </tbody>
                  </table>
                )}
              </section>

              {mode !== 'space' && (
                <datalist id="al-rooms">
                  {spaceLinks.map(l => <option key={l.guid} value={l.guid} label={l.level ? `${l.equip} · ${l.level}` : l.equip} />)}
                </datalist>
              )}
              {mode === 'space' && (
                <datalist id="al-fin-names">
                  {finList.filter(eq => !eq.cctv).map(eq => <option key={eq.finId || eq.name} value={eq.name} />)}
                  {(excluded || []).flatMap(eq => (eq.points || []).map(p => p.navName).filter(Boolean)).filter((name, i, all) => all.indexOf(name) === i).map(name => <option key={name} value={name} />)}
                </datalist>
              )}
              {mode !== 'space' && (
                <>
                  <datalist id="al-types">
                    {KNOWN_TYPES.map(t => <option key={t} value={t} />)}
                  </datalist>
                </>
              )}
              </>}
              {showTop && (
                <div className="al-top-wrap">
                  <button type="button" className="al-top" onClick={() => bodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' })} title="Back to top">
                    <i className="bx bx-up-arrow-alt" aria-hidden="true" />
                    Top
                  </button>
                </div>
              )}
            </div>

            <div className="dashboard-settings-footer">
              <span className={`al-dirty ${dirty ? '' : 'al-clean'}`}>{dirty ? 'Unsaved changes' : 'No changes'}</span>
              <button className="ds-btn ds-btn-secondary" onClick={requestClose}>Cancel</button>
              <button className="ds-btn ds-btn-primary" onClick={handleSave} disabled={saving || !dirty}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
      {confirmDialog}
      {confirmClose && (
        <ConfirmDialog
          title="Discard changes?"
          message="The links changed here are not saved. Close without saving?"
          confirmLabel="Discard"
          onConfirm={() => { setConfirmClose(false); onClose() }}
          onCancel={() => setConfirmClose(false)}
        />
      )}
    </>
  )
}
