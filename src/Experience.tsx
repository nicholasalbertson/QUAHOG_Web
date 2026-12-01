import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { AssetBoundary } from "./perf/AssetBoundary";
import { SceneGovernor } from "./perf/SceneGovernor";
import { mobileBudget } from "./mobile/profile";
import { Physics } from "@react-three/rapier";
import { loadSlice, type Building, type Landmark, type Slice } from "./slice";
import { prepareRoads } from "./world/roadPrep";
import { DISTRICTS, worldCenter, type DistrictId } from "./districts";
import { CORRIDOR_SLICE_FILE } from "./world/corridor";
import { DRESSING_ENABLED } from "./world/dressing";
import { ensureGisBuildings } from "./world/gisDistrict";
import { useGame } from "./store";
import { AerialGround } from "./world/AerialGround";
import { Roads } from "./world/Roads";
import { MedianBarriers } from "./world/MedianBarriers";
import { RoadPuddles } from "./world/RoadPuddles";
import { CinematicExposure } from "./world/CinematicExposure";
import { Bridges } from "./world/Bridges";
import { StreamingBuildings } from "./world/StreamingBuildings";
import { Tier1Models } from "./world/Tier1Models";
import { NbTier1Models } from "./world/NbTier1Models";
import { DowntownTier1Models } from "./world/DowntownTier1Models";
import { withoutTier1 } from "./world/tier1Models";
import { NB_TIER1_MODELS } from "./world/nbTier1Models";
import { GisDistrict } from "./world/GisDistrict";
import { Water } from "./world/Water";
import { Landmarks } from "./world/Landmarks";
import { StreetLife } from "./world/StreetLife";
import { Police } from "./world/Police";
import { StoryProps } from "./world/StoryProps";
import { setBuildingFootprints } from "./world/buildingAvoid";
import { setCameraBuildings, clearCameraBuildings } from "./actors/cameraBuildings";
import { SeamensBethel } from "./world/SeamensBethel";
import { Props } from "./world/Props";
import { HighMasts } from "./world/HighMasts";
import { Awnings } from "./world/Awnings";
import { Crosswalks } from "./world/Crosswalks";
import { UtilityPoles } from "./world/UtilityPoles";
import { Decals } from "./world/Decals";
import { Graffiti } from "./world/Graffiti";
import { Businesses } from "./world/Businesses";
import { Respray } from "./world/Respray";
import { NeonSigns } from "./world/NeonSigns";
import { StreetSigns } from "./world/StreetSigns";
import { TrafficLights } from "./world/TrafficLights";
import { ParkedCars, ParkedCarColliders } from "./world/ParkedCars";
import { TrafficColliders } from "./world/TrafficColliders";
import { StreetExtras } from "./world/StreetExtras";
import { RoadFixtures } from "./world/RoadFixtures";
import { Foliage } from "./world/Foliage";
import { Fences } from "./world/Fences";
import { Billboards } from "./world/Billboards";
import { Dumpsters } from "./world/Dumpsters";
import { HurricaneBarrier } from "./world/HurricaneBarrier";
import { FlatAreas } from "./world/FlatAreas";
import { Rail } from "./world/Rail";
import { Piers } from "./world/Piers";
import { AreaTrees } from "./world/AreaTrees";
import { CullByDistance } from "./world/CullByDistance";
import { Steeples } from "./world/Steeples";
import { Posters } from "./world/Posters";
import { Collectibles } from "./world/Collectibles";
import { Pickups } from "./world/Pickups";
import { HealthPickups } from "./world/HealthPickups";
import { Race } from "./world/Race";
import { Impacts } from "./world/Impacts";
import { HarborProps } from "./world/HarborProps";
import { HarborBanks } from "./world/HarborBanks";
import { Waterfront } from "./world/Waterfront";
import { PortClutter } from "./world/PortClutter";
import { Embankment } from "./world/Embankment";
import { Marina } from "./world/Marina";
import { GlbHarborDressing, GlbStreetDressing } from "./world/GlbStreetDressing";
import { StreetLights } from "./world/StreetLights";
import { Gulls } from "./world/Gulls";
import { CorridorDressing } from "./world/CorridorDressing";
import { TrafficStopZones } from "./world/TrafficStopZones";
import { CobbleCurbPads } from "./world/CobbleCurbPads";
import { SkidMarks } from "./world/SkidMarks";
import { Rain } from "./world/Rain";
import { Snow } from "./world/Snow";
import { Snowbanks } from "./world/Snowbanks";
import { Tracers } from "./world/Tracers";
import { Consequence } from "./world/Consequence";
import { Hazards } from "./world/Hazards";
import { setWaterZones } from "./world/waterZones";
import { Safehouse } from "./world/Safehouse";
import { Hospital } from "./world/Hospital";
import { Heroes } from "./world/Heroes";
import { Ambient } from "./earth/Ambient";
import { DayNight } from "./world/DayNight";
import { EnvLight } from "./world/EnvLight";
import { GameSystems } from "./world/GameSystems";
import { ShopInteract } from "./world/ShopInteract";
import { MissionRunner } from "./world/MissionRunner";
import { ObjectiveBeacon } from "./world/ObjectiveBeacon";
import { RenderDiagnostics } from "./world/RenderDiagnostics";
const Effects = lazy(() => import("./world/Effects").then((mod) => ({ default: mod.Effects })));
import { CoastCampaign } from "./campaign/CoastCampaign";
import { AutoQuality } from "./perf/AutoQuality";
import { SimBootstrap } from "./sim/SimBootstrap";
import { ContactWiring } from "./sim/ContactWiring";
import { Player } from "./actors/Player";
import { Car } from "./actors/Car";
import { Boat } from "./actors/Boat";
import { SpawnGuard } from "./world/SpawnGuard";
import { FollowCamera } from "./actors/FollowCamera";

// Post-processing, toggleable from settings (§26).
function FxGate() {
  const on = useGame((s) => s.fxOn);
  const quality = useGame((s) => s.quality);
  return on && quality > 0 ? <Suspense fallback={null}><Effects /></Suspense> : null;
}

// Shadow rendering toggle (§26) — a real perf lever for low-end / mobile: when
// off, the per-frame shadow-map pass is skipped entirely.
function ShadowGate() {
  const on = useGame((s) => s.shadows);
  const quality = useGame((s) => s.quality);
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.shadowMap.enabled = on && mobileBudget(quality).shadows;
    gl.shadowMap.needsUpdate = true;
  }, [gl, on, quality]);
  return null;
}

// Landmarks rendered as hand-detailed models (so the generic beam/label is skipped).
// Include NB tier1 display names so "Double Bank Building" etc. don't float
// over an already-mounted hero GLB (visual audit P1).
const MODELED = new Set<string>([
  "Seamen's Bethel",
  "Mariner's Home",
  "Mariners' Home",
  ...NB_TIER1_MODELS.map((m) => m.name),
]);
// Fall River integration (2026-11-03): the playable core is no longer a
// single hardcoded point — it comes from the active district registry
// (districts.ts). newBedford keeps CORE exactly ([-266, -100]); fallRiver
// uses its package center. Layers that take slice [east, north] get
// `center`; layers that take world [x, z] get `world` (below, in the
// component). NB-only mounts (GIS district, mall hub, harbor dressing)
// are gated on district.id === "newBedford" so Fall River renders
// roads + buildings + water only, per the minimalist directive.
// Dartmouth Mall (full-game plan item 2): the mall building's tile footprint
// centroid (tile b_-12_1, named "Dartmouth Mall"), slice coords and its world
// equivalent. The mall interior-roads centroid sits ~180 m south; the
// building is the landmark anchor. The FAST_TRAVEL "Dartmouth Mall" point
// was moved 2026-11-03 from Route 6 ([-3921, 360], ~2.1 km away) to the
// mall's interior drive (world [-5887.3, -552.3], slice (-5887.3, 552.3)):
// nearest drivable road to the centroid (110.1 m), outside the footprint
// (7.5 m clear; car spawn 10.7 m clear) — NOT the centroid itself, which
// sits inside the building footprint.
const MALL_SLICE: [number, number] = [-5932.5, 652.7];
const MALL_WORLD: [number, number] = [-5932.5, -652.7];
const MALL_LANDMARK: Landmark = { name: "Dartmouth Mall", kind: "mall", pos: MALL_SLICE };

export function Experience({ onReady, onProgress }: { onReady?: (s: Slice) => void; onProgress?: (f: number) => void }) {
  // Corridor phase 1 (2026-11-07): NO remount on district switch. The store
  // district is the TARGET (what to fetch); activeDistrictId is the district
  // whose slice is currently RENDERED. They differ only during the ~1 s
  // fetch after a fast-travel tap — the old district keeps rendering
  // (correct: the player is still standing in it) until the new slice
  // arrives, then the render switches and onReady fires the teleport. The
  // Physics world + player/car bodies persist across the switch, which is
  // what makes the teleport safe: no body is ever destroyed mid-flight.
  const targetDistrictId = useGame((s) => s.district);
  const [activeDistrictId, setActiveDistrictId] = useState<DistrictId>(() => useGame.getState().district);
  const district = DISTRICTS[activeDistrictId];
  const targetDistrict = DISTRICTS[targetDistrictId];
  const [slice, setSlice] = useState<Slice | null>(null);
  // Prepared-slice cache (ref, not state: no render depends on it). A
  // revisited district activates synchronously, with no refetch and no
  // re-prepare (prepareRoads mutates the road list; it runs once per slice).
  const sliceCache = useRef<Partial<Record<DistrictId, Slice>>>({});
  // Corridor slice (gap roads/water between districts): loaded once.
  const [corridor, setCorridor] = useState<Slice | null>(null);
  const center = district.center; // slice [east, north]
  const world = worldCenter(district); // world [x, z]
  const [focus, setFocus] = useState<[number, number]>(center);
  useEffect(() => { setFocus(center); }, [center]);
  const isNB = district.id === "newBedford";
  // Tier-1 approved-model mount (batches 2 + 3, Nic 2026-11-03): the 10
  // replaced generic extrusions are filtered out of the fallback list so
  // the GLBs do not double-render (coincident walls would z-fight). In New
  // Bedford the slice list is empty, so this is a no-op there; camera
  // sweeps, ped avoidance, and graffiti keep the FULL list elsewhere.
  const buildingsNoTier1 = useMemo(
    () => (slice ? withoutTier1(slice.buildings) : []),
    [slice],
  );
  // Rt 18 programme (2026-11-02, item 7): the real 62 GIS footprints for
  // the awning facade filter. The slice's own buildings array is empty, so
  // passing it made the filter a no-op. GIS load is cached/shared with
  // <GisDistrict>, so this costs no extra fetch.
  const [gisBuildings, setGisBuildings] = useState<Building[]>([]);
  const paused = useGame((s) => s.paused);
  const gameId = useGame((s) => s.gameId); // remount per-game props (collectibles) on New Game

  // Corridor slice (gap roads/water between districts): loaded once at
  // mount, in parallel with the district slice. It does NOT gate onReady —
  // the player spawns in a district, far from any corridor, so a ~1 s
  // delay before the corridor roads appear is invisible. Its roads go
  // through the same prepareRoads pipeline; the district exemptions are
  // name-based and the exempted roads are all in-district (the corridor
  // bake excludes them), so the choice of districtId is inert here.
  useEffect(() => {
    let alive = true;
    loadSlice(CORRIDOR_SLICE_FILE)
      .then((s) => {
        if (!alive) return;
        s.roads = prepareRoads(s.roads, s.water ?? [], [], "newBedford");
        setCorridor(s);
      })
      .catch((e) => console.error(e));
    return () => { alive = false; };
  }, []);

  // GIS buildings (NB-only data for the awning filter + camera sweep):
  // loaded once at mount, not per district.
  useEffect(() => {
    let alive = true;
    ensureGisBuildings().then((d) => { if (alive) { setGisBuildings(d.buildings); setCameraBuildings("gis", d.buildings); } });
    return () => { alive = false; };
  }, []);

  // District slice loading (no remount): re-runs when the TARGET district
  // changes. A cached slice activates synchronously; otherwise the fetch
  // runs and the render switches when it arrives (onReady fires the
  // pending fast-travel teleport). The old district keeps rendering until
  // then — the player is still standing in it.
  useEffect(() => {
    let alive = true;
    const activate = (s: Slice) => {
      if (!alive) return;
      sliceCache.current[targetDistrict.id] = s;
      setSlice(s);
      useGame.getState().setSlice(s);
      // Camera-inside-building fix (2026-11-03): register the district's
      // shipped footprints for the geometric camera sweep — this is what
      // keeps the camera out of visual-only buildings (Fall River's whole
      // slice; New Bedford's slice array is empty, its buildings come
      // from tiles + GIS below). No collider cost, no gameplay change.
      setCameraBuildings("slice", s.buildings);
      // Ped building-avoidance: OSM footprints around the district core.
      // NB box preserved exactly (core (-266,-100) -> x[-360,-170],
      // north[-200,0]); FR uses the same relative offsets from its
      // package center so the rule is one rule, not two boxes.
      const c = targetDistrict.center;
      const dxMin = -360 - -266, dxMax = -170 - -266;
      const dnMin = -200 - -100, dnMax = 0 - -100;
      setBuildingFootprints("osm", s.buildings.filter((b) => {
        let minE = Infinity, maxE = -Infinity, minN = Infinity, maxN = -Infinity;
        for (const [e, n] of b.footprint) {
          if (e < minE) minE = e; if (e > maxE) maxE = e;
          if (n < minN) minN = n; if (n > maxN) maxN = n;
        }
        return maxE >= c[0] + dxMin && minE <= c[0] + dxMax
          && maxN >= c[1] + dnMin && minN <= c[1] + dnMax;
      }));
      setActiveDistrictId(targetDistrict.id);
      onReady?.(s);
    };
    const cached = sliceCache.current[targetDistrict.id];
    if (cached) {
      activate(cached);
      return () => { alive = false; };
    }
    loadSlice(targetDistrict.sliceFile, (f) => { if (alive) onProgress?.(f); })
      .then((s) => {
        if (!alive) return;
        // Load-time road pipeline (roadPrep.prepareRoads): SKIP filter,
        // causeway flags, fork cleanup, name normalization, plus the
        // district exemptions (mall interior for NB, named service
        // access roads for FR). NB output is bit-identical to the old
        // inline code. Prepared ONCE here, then cached — a cached slice
        // is never re-prepared.
        s.roads = prepareRoads(s.roads, s.water ?? [], s.landmarks.map((l) => l.name), targetDistrict.id);
        activate(s);
      })
      .catch((e) => console.error(e));
    return () => { alive = false; };
  }, [targetDistrict.id, onReady, onProgress]);

  // Water zones (blocked-water logic) cover the RENDERED district plus the
  // corridor: the corridor's rivers/canals must block the player too, and
  // its bridges must count as safe corridors. Re-merged whenever either
  // slice changes; during a district fetch the old district's zones stay
  // (correct — the old district is still rendered).
  useEffect(() => {
    if (!slice) return;
    setWaterZones(
      [...(slice.water ?? []), ...(corridor?.water ?? [])],
      [...slice.roads, ...(corridor?.roads ?? [])],
      slice.islands ?? [],
      slice.barrier ?? [],
    );
  }, [slice, corridor]);

  // Clear the shared building registries only when Experience unmounts
  // (app close). On a district switch the old district's registrations
  // stay until the new slice's activate() overwrites them — clearing them
  // mid-fetch would leave the camera sweep + ped avoidance blind while
  // the old district is still rendered.
  useEffect(() => () => {
    setBuildingFootprints("osm", []);
    clearCameraBuildings();
  }, []);

  return (
    <>
      <DayNight />
      <EnvLight />
      <CinematicExposure />
      <GameSystems />
      <AutoQuality />
      <SceneGovernor />
      <FocusTracker onMove={setFocus} />
      <CoastCampaign />
      <ShopInteract />
      <SimBootstrap />
      <MissionRunner />
      <ObjectiveBeacon />
      <RenderDiagnostics />
      <Consequence />
      <Hazards />

      <Physics gravity={[0, -9.81, 0]} paused={paused}>
        <AerialGround origin={slice?.origin} />
        <Player />
        <Car />
        {/* Spawn guard: holds both bodies parked (disabled) until the ground
            tile under the spawn point is confirmed mounted, or the 5 s
            timeout fires the fallback. Inside <Physics> so it can read the
            Rapier bodies; it renders nothing. */}
        <SpawnGuard />
        <Boat />
        {slice && (
          <>
            <AssetBoundary label="roads">
            <Roads roads={slice.roads} anchor={focus} />
            </AssetBoundary>
            <MedianBarriers roads={slice.roads} />
            <Embankment roads={slice.roads} />
            <RoadPuddles roads={slice.roads} center={world} />
            <Snowbanks roads={slice.roads} />
            <Bridges roads={slice.roads} />
            <AssetBoundary label="buildings">
            <StreamingBuildings fallback={buildingsNoTier1} center={focus} />
            </AssetBoundary>
            {/* Build 002: real MassGIS roofprints for the New Bedford waterfront.
                NB-only: Fall River's buildings come from its own slice. */}
            {isNB && <GisDistrict />}
            {/* generic markers, minus landmarks we hand-model, plus the
                Dartmouth Mall landmark (full-game plan item 2 — the slice
                has no mall landmark; the tile building gives the anchor).
                NB-only: FR landmarks come from its own slice. */}
            <Landmarks landmarks={[...slice.landmarks.filter((l) => !MODELED.has(l.name)), ...(isNB ? [MALL_LANDMARK] : [])]} />
            {slice.landmarks
              .filter((l) => l.name === "Seamen's Bethel")
              .map((l, i) => (
                <SeamensBethel key={i} landmark={l} />
              ))}
          </>
        )}
        {/* Corridor phase 1: gap roads between districts (I-195 / MA 24 /
            US 6). Loaded once at mount; renders alongside whichever
            district is active. The tile streamer already loads corridor
            tiles by player position (global manifest), so no tile layer
            is needed here — just the road + bridge geometry. */}
        {corridor && (
          <>
            <Roads roads={corridor.roads} anchor={focus} />
            <Bridges roads={corridor.roads} />
          </>
        )}
        {/* Heroes use RigidBody colliders → must live inside <Physics> */}
        <AssetBoundary label="heroes">
          <Heroes />
        </AssetBoundary>
        {/* Rt 18 programme (2026-11-02, item 2): lamp, stop/meter and
            utility pole colliders are GONE — street furniture is
            drivable-through with a small damage hook in <Car> now, not a
            physics wall. Parked cars and traffic stay solid. */}
        {slice && <ParkedCarColliders roads={slice.roads} center={world} />}
        {/* Full-game plan item 2: the mall's second parking hub — same
            builder, same guards, its own center. Colliders live here
            inside <Physics>; the visuals mount outside <CullByDistance>
            below (the mall is 5.9 km from the core, beyond its radius).
            NB-only. */}
        {isNB && slice && <ParkedCarColliders roads={slice.roads} center={MALL_WORLD} hub="mall" />}
        <TrafficColliders />
        {/* Cobble curb pads render RigidBody colliders → must live inside
            <Physics>. (Moved here 2026-11-08: PR #25 mounted them outside
            <Physics>, which crashed the scene on boot with "useRapier must
            be used within <Physics />" — 0 draws / white screen.) */}
        {isNB && slice && <CobbleCurbPads roads={slice.roads} center={world} />}
        {/* §1.9.7/§3.3.6: resolves real Rapier contacts between the player
            car and live traffic / police actors (polls contactPairsWith).
            Renders nothing; lives inside <Physics> next to the colliders
            it reads. */}
        <ContactWiring />
        <FollowCamera />
      </Physics>

      {/* Area polys sit BELOW the road apron (0.04) so roads/sidewalks always
          render over them — at the old 0.05-0.06 they tied the road surface
          (0.06) and z-fought, bleeding green/grey through the pavement. */}
      {slice && <FlatAreas polys={slice.parking} color="#46474d" y={0.03} repeat={0.06} roughness={0.95} />}
      {corridor && <FlatAreas polys={corridor.parking} color="#46474d" y={0.03} repeat={0.06} roughness={0.95} />}
      {slice && <FlatAreas polys={slice.beach} color="#c8b88a" y={0.026} repeat={0.04} />}
      {slice && <FlatAreas polys={slice.wood} color="#39512c" y={0.032} />}
      {slice && <FlatAreas polys={slice.cemetery} color="#566048" y={0.034} />}
      {slice && <FlatAreas polys={slice.parks} color="#4f6e3a" y={0.036} />}
      {slice && <Rail paths={slice.rail} />}
      {slice && <Piers paths={slice.pier} water={slice.water} islands={slice.islands} center={world} />}
      {DRESSING_ENABLED && slice && <AreaTrees areas={slice.wood} step={9} cap={800} />}
      {DRESSING_ENABLED && slice && <AreaTrees areas={slice.parks} step={16} cap={300} />}
      {slice && <Steeples points={slice.church} />}
      {slice && slice.water?.length > 0 && (
        <AssetBoundary label="water">
          <Water polys={slice.water} holes={slice.islands ?? []} />
        </AssetBoundary>
      )}
      {/* Corridor gap water (rivers/canals between districts) — no islands. */}
      {corridor && corridor.water?.length > 0 && <Water polys={corridor.water} holes={[]} />}
      {/* Harbor banks (riprap + inland grass): landscape readability, not
          clutter — NB-only, ungated by DRESSING_ENABLED. */}
      {isNB && slice && slice.water?.length > 0 && (
        <HarborBanks polys={slice.water} center={world} />
      )}
      {/* NB harbor dressing (pilings, buoys, boats): NB-only. The container
          clutter (PortClutter) is gated by the minimalist dressing switch
          below; HarborProps' own land-side gear boxes are gated inside
          HarborProps itself (see that file). */}
      {isNB && slice && slice.water?.length > 0 && (
        <HarborProps polys={slice.water} center={world} />
      )}
      {isNB && slice && slice.water?.length > 0 && (
        <Waterfront polys={slice.water} center={world} />
      )}
      {DRESSING_ENABLED && isNB && slice && slice.water?.length > 0 && (
        <PortClutter polys={slice.water} center={world} roads={slice.roads} />
      )}
      <Marina />
      <Gulls />
      <CullByDistance center={center} radius={820}>
      {/* Minimalist directive: dressing OFF by default. Trees, awnings, signs,
          stop lights, foliage, GLB street/harbor accents all follow the switch.
          Parked cars, crosswalks, utility poles stay on. */}
      {DRESSING_ENABLED && slice && <Props roads={slice.roads} center={world} />}
      {DRESSING_ENABLED && slice && <GlbStreetDressing roads={slice.roads} center={world} />}
      {/* §7.6.1/7.6.3 — the lighting layer on the same lamp posts: instanced
          emissive glows + a tiered real point-light pool (low 0 / med 4 / high 8).
          Gated with the dressing: without the posts, the glows would float. */}
      {DRESSING_ENABLED && slice && <StreetLights roads={slice.roads} center={world} />}
      {DRESSING_ENABLED && slice && <HighMasts roads={slice.roads} center={world} />}
      {DRESSING_ENABLED && slice && <Awnings roads={slice.roads} center={world} buildings={gisBuildings} />}
      {slice && <Crosswalks roads={slice.roads} center={world} />}
      {slice && <UtilityPoles roads={slice.roads} center={world} />}
      {slice && <Decals roads={slice.roads} center={world} />}
      {slice && <Graffiti roads={slice.roads} buildings={slice.buildings} center={world} />}
      {DRESSING_ENABLED && slice && <StreetSigns roads={slice.roads} center={world} />}
      {DRESSING_ENABLED && slice && <TrafficLights roads={slice.roads} center={world} />}
      {/* Silent stop-lines so traffic still halts at red when dressing is off (#26). */}
      {!DRESSING_ENABLED && slice && <TrafficStopZones roads={slice.roads} center={world} />}
      {/* Allowlisted Water St + Johnny Cake Hill furniture only (#18/#21). */}
      {isNB && slice && <CorridorDressing roads={slice.roads} center={world} />}
      {slice && <ParkedCars roads={slice.roads} center={world} />}
      {DRESSING_ENABLED && slice && <StreetExtras roads={slice.roads} center={world} />}
      {DRESSING_ENABLED && slice && <RoadFixtures roads={slice.roads} center={world} />}
      {DRESSING_ENABLED && slice && <Foliage roads={slice.roads} center={world} />}
      {DRESSING_ENABLED && slice && <Fences roads={slice.roads} center={world} />}
      {DRESSING_ENABLED && slice && <Billboards roads={slice.roads} center={world} />}
      {DRESSING_ENABLED && slice && <Dumpsters roads={slice.roads} center={world} />}
      </CullByDistance>
      {DRESSING_ENABLED && isNB && (
        <GlbHarborDressing
          points={[
            { x: -180, z: 40, yaw: 0.4, kind: "boat" },
            { x: -210, z: 55, yaw: -0.6, kind: "sail" },
            { x: -150, z: 70, yaw: 1.1, kind: "boat" },
            { x: -240, z: 30, yaw: 0.2, kind: "buoy" },
            { x: -260, z: 90, yaw: 0.9, kind: "container" },
            { x: -120, z: 100, yaw: -0.3, kind: "sail" },
          ]}
        />
      )}
      {/* Full-game plan item 2: mall-hub parked cars. Mounted OUTSIDE the
          cull block above on purpose — the mall is far beyond its 820 m
          radius, so inside it these cars would never render. reportCount
          is off so the overlay keeps reporting the core hub's count.
          NB-only. */}
      {isNB && slice && <ParkedCars roads={slice.roads} center={MALL_WORLD} reportCount={false} hub="mall" />}
      {slice && <HurricaneBarrier paths={slice.barrier} />}
      {slice && (
        <AssetBoundary label="street-life">
          <StreetLife roads={slice.roads} center={world} />
        </AssetBoundary>
      )}
      <StoryProps />
      {/* Tier-1 approved-model mount (batches 2 + 3): visual-only GLBs at
          their real Fall River footprints. OUTSIDE <Physics> (no colliders)
          and OUTSIDE <CullByDistance> (FR models sit kilometres from the NB
          core, beyond its radius) on purpose. FR-district only. */}
      {!isNB && <AssetBoundary label="tier1"><Tier1Models /></AssetBoundary>}
      {/* New Bedford Tier-1 mount (batches 4–8, bulk job 2026-11-03):
          visual-only GLBs at their GIS/tile footprints. Same outside-
          Physics, outside-CullByDistance placement. NB-district only. */}
      {isNB && <AssetBoundary label="nb-tier1"><NbTier1Models /></AssetBoundary>}
      {isNB && <AssetBoundary label="downtown"><DowntownTier1Models /></AssetBoundary>}
      <Safehouse />
      <Hospital />
      <Businesses />
      <Respray />
      <NeonSigns />
      <Collectibles key={gameId} />
      <Pickups />
      <HealthPickups />
      <Race />
      <Posters />
      {/* Police re-enabled 2026-11-08 per Nic ("turn on to test"), with the
          car-mode standoff fix in world/Police.tsx. */}
      <Police />
      <Tracers />
      <Impacts />
      <SkidMarks />
      <Rain />
      <Snow />
      <Ambient weather="clear" />

      <FxGate />
      <ShadowGate />
    </>
  );
}

function FocusTracker({ onMove }: { onMove: (next: [number, number]) => void }) {
  const last = useRef<[number, number]>([1e9, 1e9]);
  const cb = useRef(onMove);
  cb.current = onMove;
  useFrame(({ camera }) => {
    const next: [number, number] = [camera.position.x, -camera.position.z];
    if (Math.hypot(next[0] - last.current[0], next[1] - last.current[1]) < 140) return;
    last.current = next;
    cb.current(next);
  });
  return null;
}
