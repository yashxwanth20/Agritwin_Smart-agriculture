import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Compass,
  Droplets,
  Eye,
  FlaskConical,
  Leaf,
  Maximize2,
  Pencil,
  Power,
  Radio,
  RotateCcw,
  Sliders,
  Thermometer,
  Wind,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { CropSpec, FarmZone } from '../types';
import { CropManagementPanel } from './CropManagementPanel';
import { buildZoneCropPlants, disposeGroupChildren } from './cropModels3D';

interface DigitalTwin3DProps {
  zones: FarmZone[];
  crops: CropSpec[];
  selectedZoneId: string;
  onSelectZone: (zoneId: string) => void;
  onToggleIrrigation: (zoneId: string, active: boolean) => void;
  onUpdateZoneCrop: (zoneId: string, cropType: string) => Promise<void>;
  onInjectCondition: (payload: {
    zone_id: string;
    soil_moisture: number;
    temperature: number;
    humidity: number;
    soil_ph: number;
    rainfall_mm: number;
  }) => void;
  isDark: boolean;
  busyZoneId: string | null;
  savingCropZoneId: string | null;
}

interface ZoneSceneHandle {
  soilMat: THREE.MeshStandardMaterial;
  borderMat: THREE.MeshBasicMaterial;
  cropGroup: THREE.Group;
  swayMeshes: THREE.Object3D[];
  currentCropType: string;
  cropMat: THREE.MeshStandardMaterial;
  beaconMat: THREE.MeshBasicMaterial;
  sprayGroup: THREE.Group;
  sprayParticles: THREE.Points;
  center: THREE.Vector3;
  layout: { x: number; z: number; w: number; d: number };
}

const ZONE_LAYOUT: Record<string, { x: number; z: number; w: number; d: number }> = {
  'zone-a': { x: -7.5, z: -6.2, w: 12.2, d: 9.6 },
  'zone-b': { x: 7.5, z: -6.2, w: 12.2, d: 9.6 },
  'zone-c': { x: -7.5, z: 6.2, w: 12.2, d: 9.6 },
  'zone-d': { x: 7.5, z: 6.2, w: 12.2, d: 9.6 },
};

export const DigitalTwin3D: React.FC<DigitalTwin3DProps> = ({
  zones,
  crops,
  selectedZoneId,
  onSelectZone,
  onToggleIrrigation,
  onUpdateZoneCrop,
  onInjectCondition,
  isDark,
  busyZoneId,
  savingCropZoneId,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRefs = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    zoneHandles: Record<string, ZoneSceneHandle>;
    ambientLight: THREE.AmbientLight;
    dirLight: THREE.DirectionalLight;
  } | null>(null);

  const selectedZone = zones.find((z) => z.id === selectedZoneId) || zones[0];
  const [editingCropZoneId, setEditingCropZoneId] = useState<string | null>(null);
  const [cropSavedBanner, setCropSavedBanner] = useState<string | null>(null);
  const [cropError, setCropError] = useState<string | null>(null);
  const [showSimDrawer, setShowSimDrawer] = useState(false);
  const [simMoisture, setSimMoisture] = useState(28);
  const [simTemp, setSimTemp] = useState(35);
  const [simHum, setSimHum] = useState(38);
  const [simPh, setSimPh] = useState(6.4);

  useEffect(() => {
    if (selectedZone?.latest_reading) {
      setSimMoisture(selectedZone.latest_reading.soil_moisture);
      setSimTemp(selectedZone.latest_reading.temperature);
      setSimHum(selectedZone.latest_reading.humidity);
      setSimPh(selectedZone.latest_reading.soil_ph);
    }
  }, [selectedZone?.id]);

  // Initialize Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 520;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDark ? 0x061f18 : 0xeaf6ef);
    scene.fog = new THREE.FogExp2(isDark ? 0x061f18 : 0xeaf6ef, 0.012);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 200);
    camera.position.set(22, 18, 24);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.minDistance = 10;
    controls.maxDistance = 52;
    controls.target.set(0, 0, 0);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, isDark ? 0.65 : 0.9);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xd1fae5, 0x3f2e21, 0.45);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfffbeb, isDark ? 1.15 : 1.4);
    dirLight.position.set(18, 28, 16);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 80;
    const d = 24;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    scene.add(dirLight);

    // Farm Base Meadow
    const meadowGeo = new THREE.BoxGeometry(38, 1.2, 32);
    const meadowMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x163828 : 0x7cb369,
      roughness: 0.92,
    });
    const meadow = new THREE.Mesh(meadowGeo, meadowMat);
    meadow.position.set(0, -0.65, 0);
    meadow.receiveShadow = true;
    scene.add(meadow);

    // Gravel Cross Access Roads
    const roadMat = new THREE.MeshStandardMaterial({ color: 0xc2b29b, roughness: 0.95 });
    const roadX = new THREE.Mesh(new THREE.BoxGeometry(36, 0.08, 2.2), roadMat);
    roadX.position.set(0, 0.0, 0);
    roadX.receiveShadow = true;
    scene.add(roadX);

    const roadZ = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 30), roadMat);
    roadZ.position.set(0, 0.0, 0);
    roadZ.receiveShadow = true;
    scene.add(roadZ);

    // Central Water Cistern & Pump Station at (0, 0, 0) hub edge
    const hubGroup = new THREE.Group();
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 2.2, 20),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.2 })
    );
    tank.position.set(0, 1.1, -13.4);
    tank.castShadow = true;
    hubGroup.add(tank);

    const pumpRoof = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.2, 1.8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.3 })
    );
    pumpRoof.position.set(0, 2.35, -13.4);
    pumpRoof.rotation.x = 0.22;
    hubGroup.add(pumpRoof);
    scene.add(hubGroup);

    // Perimeter Fence Posts
    const postGeo = new THREE.BoxGeometry(0.22, 0.9, 0.22);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x78553a, roughness: 0.9 });
    for (let x = -17; x <= 17; x += 3.4) {
      for (const z of [-14.8, 14.8]) {
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(x, 0.45, z);
        post.castShadow = true;
        scene.add(post);
      }
    }

    // Build Interactive Farm Zones
    const zoneHandles: Record<string, ZoneSceneHandle> = {};
    const clickableTargets: THREE.Object3D[] = [];

    Object.entries(ZONE_LAYOUT).forEach(([zoneId, layout]) => {
      const zoneGroup = new THREE.Group();
      zoneGroup.position.set(layout.x, 0, layout.z);

      // Soil Bed
      const soilGeo = new THREE.BoxGeometry(layout.w, 0.3, layout.d);
      const soilMat = new THREE.MeshStandardMaterial({
        color: 0x4b382a,
        roughness: 0.95,
      });
      const soilMesh = new THREE.Mesh(soilGeo, soilMat);
      soilMesh.position.y = 0.15;
      soilMesh.receiveShadow = true;
      soilMesh.userData = { zoneId };
      zoneGroup.add(soilMesh);
      clickableTargets.push(soilMesh);

      // Selection Highlight Frame
      const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(layout.w + 0.25, 0.38, layout.d + 0.25));
      const borderMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.25 });
      const border = new THREE.LineSegments(borderGeo, borderMat);
      border.position.y = 0.2;
      zoneGroup.add(border);

      // Raised crop furrows + dynamic 3D crop plants container
      const cropMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.72 });
      const rowCount = 4;
      for (let r = 0; r < rowCount; r++) {
        const rz = -layout.d / 2 + 1.5 + r * ((layout.d - 3.0) / (rowCount - 1));
        const ridge = new THREE.Mesh(
          new THREE.BoxGeometry(layout.w - 1.4, 0.14, 0.65),
          new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.95 })
        );
        ridge.position.set(0, 0.33, rz);
        ridge.receiveShadow = true;
        zoneGroup.add(ridge);
      }

      const initialZone = zones.find((z) => z.id === zoneId);
      const initialCropType = initialZone?.crop_type || 'Tomato';
      const cropGroup = new THREE.Group();
      cropGroup.userData = { zoneId };
      const built = buildZoneCropPlants(zoneId, initialCropType, layout.w, layout.d, cropMat);
      cropGroup.add(built.plantsGroup);
      zoneGroup.add(cropGroup);
      clickableTargets.push(cropGroup);

      // Irrigation Manifold & Sprinkler Risers
      const pipeMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.45, roughness: 0.4 });
      const mainPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, layout.w - 1.2, 8), pipeMat);
      mainPipe.rotation.z = Math.PI / 2;
      mainPipe.position.set(0, 0.36, 0);
      zoneGroup.add(mainPipe);

      const sprayGroup = new THREE.Group();
      const sprinklerPositions = [-3.6, 0, 3.6];
      sprinklerPositions.forEach((sx) => {
        const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.85, 8), pipeMat);
        riser.position.set(sx, 0.72, 0);
        zoneGroup.add(riser);
      });

      // Water droplet particle cloud for active irrigation
      const particleCount = 180;
      const positions = new Float32Array(particleCount * 3);
      for (let i = 0; i < particleCount; i++) {
        const headX = sprinklerPositions[i % sprinklerPositions.length];
        const angle = (i / particleCount) * Math.PI * 2 * 5;
        const radius = (i % 15) * 0.18;
        positions[i * 3] = headX + Math.cos(angle) * radius;
        positions[i * 3 + 1] = 1.15 + Math.sin(((i % 15) / 15) * Math.PI) * 1.15;
        positions[i * 3 + 2] = Math.sin(angle) * radius;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const pMat = new THREE.PointsMaterial({
        color: 0x38bdf8,
        size: 0.18,
        transparent: true,
        opacity: 0.85,
      });
      const sprayParticles = new THREE.Points(pGeo, pMat);
      sprayGroup.add(sprayParticles);
      sprayGroup.visible = false;
      zoneGroup.add(sprayGroup);

      // ESP32 IoT Sensor Node Stake at corner of zone
      const sensorGroup = new THREE.Group();
      sensorGroup.position.set(layout.w / 2 - 1.1, 0.3, layout.d / 2 - 1.1);
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.07, 1.9, 8),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.3 })
      );
      pole.position.y = 0.95;
      pole.castShadow = true;
      sensorGroup.add(pole);

      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.52, 0.32),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
      );
      box.position.y = 1.4;
      box.userData = { zoneId };
      sensorGroup.add(box);
      clickableTargets.push(box);

      const solarPanel = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.06, 0.45),
        new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.6, roughness: 0.2 })
      );
      solarPanel.position.y = 1.95;
      solarPanel.rotation.x = 0.35;
      sensorGroup.add(solarPanel);

      const beaconMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), beaconMat);
      beacon.position.y = 2.15;
      beacon.userData = { zoneId };
      sensorGroup.add(beacon);
      clickableTargets.push(beacon);

      zoneGroup.add(sensorGroup);
      scene.add(zoneGroup);

      zoneHandles[zoneId] = {
        soilMat,
        borderMat,
        cropGroup,
        swayMeshes: built.swayMeshes,
        currentCropType: initialCropType,
        cropMat,
        beaconMat,
        sprayGroup,
        sprayParticles,
        center: new THREE.Vector3(layout.x, 0.5, layout.z),
        layout,
      };
    });

    sceneRefs.current = {
      scene,
      camera,
      controls,
      zoneHandles,
      ambientLight,
      dirLight,
    };

    // Raycaster for click selection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return; // Ignore orbit drags
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableTargets, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        let hitZoneId: string | undefined;
        while (obj && !hitZoneId) {
          hitZoneId = obj.userData?.zoneId;
          obj = obj.parent;
        }
        if (hitZoneId) {
          onSelectZone(hitZoneId);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // ResizeObserver
    const resizeObs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width;
        const h = entry.contentRect.height;
        if (w > 0 && h > 0) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      }
    });
    resizeObs.observe(container);

    // Animation loop
    let animId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      animId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      Object.values(zoneHandles).forEach((handle) => {
        // Gentle wind sway on crops
        handle.swayMeshes.forEach((mesh) => {
          const phase = mesh.userData.phase || 0;
          mesh.rotation.z = Math.sin(t * 1.8 + phase) * 0.04;
        });

        // Animate sprinkler mist if irrigation active
        if (handle.sprayGroup.visible) {
          handle.sprayParticles.rotation.y = t * 2.4;
          handle.sprayParticles.position.y = Math.sin(t * 8) * 0.06;
        }
      });

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRefs.current = null;
    };
  }, []);

  // Sync theme lighting
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const bgHex = isDark ? 0x061f18 : 0xeaf6ef;
    refs.scene.background = new THREE.Color(bgHex);
    refs.scene.fog = new THREE.FogExp2(bgHex, 0.012);
    refs.ambientLight.intensity = isDark ? 0.65 : 0.9;
    refs.dirLight.intensity = isDark ? 1.15 : 1.4;
  }, [isDark]);

  // Sync live zone telemetry into 3D visuals
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;

    zones.forEach((z) => {
      const handle = refs.zoneHandles[z.id];
      if (!handle) return;

      // Rebuild ONLY this zone's 3D plants if its crop type changed
      if (z.crop_type !== handle.currentCropType) {
        disposeGroupChildren(handle.cropGroup, handle.cropMat);
        const rebuilt = buildZoneCropPlants(
          z.id,
          z.crop_type,
          handle.layout.w,
          handle.layout.d,
          handle.cropMat
        );
        handle.cropGroup.add(rebuilt.plantsGroup);
        handle.swayMeshes = rebuilt.swayMeshes;
        handle.currentCropType = z.crop_type;
      }

      const m = z.latest_reading?.soil_moisture ?? 50;
      const score = z.crop_health.score;

      // Soil darkness scales with moisture
      const wetness = Math.max(0, Math.min(1, (m - 20) / 55));
      const drySoil = new THREE.Color(0x8c6d4f);
      const moistSoil = new THREE.Color(0x362417);
      handle.soilMat.color.copy(drySoil).lerp(moistSoil, wetness);

      // Crop foliage color reflects crop health
      if (score >= 82) {
        handle.cropMat.color.setHex(0x16a34a); // Lush emerald
      } else if (score >= 62) {
        handle.cropMat.color.setHex(0x84cc16); // Mild yellow-green stress
      } else {
        handle.cropMat.color.setHex(0xd97706); // Dry amber stress
      }

      // Beacon color
      if (score < 62 || m < z.moisture_min) {
        handle.beaconMat.color.setHex(0xf43f5e);
      } else if (z.irrigation_active) {
        handle.beaconMat.color.setHex(0x38bdf8);
      } else {
        handle.beaconMat.color.setHex(0x10b981);
      }

      // Selection border
      const isSelected = z.id === selectedZoneId;
      handle.borderMat.color.setHex(isSelected ? 0x34d399 : 0x64748b);
      handle.borderMat.opacity = isSelected ? 1.0 : 0.25;

      // Irrigation spray particles
      handle.sprayGroup.visible = z.irrigation_active;
    });
  }, [zones, selectedZoneId]);

  const setCameraPreset = (preset: 'iso' | 'top' | 'focus') => {
    const refs = sceneRefs.current;
    if (!refs) return;
    if (preset === 'iso') {
      refs.camera.position.set(22, 18, 24);
      refs.controls.target.set(0, 0, 0);
    } else if (preset === 'top') {
      refs.camera.position.set(0, 34, 0.1);
      refs.controls.target.set(0, 0, 0);
    } else if (preset === 'focus' && selectedZone) {
      const handle = refs.zoneHandles[selectedZone.id];
      if (handle) {
        refs.controls.target.copy(handle.center);
        refs.camera.position.set(handle.center.x + 9, 9, handle.center.z + 10);
      }
    }
    refs.controls.update();
  };

  const adjustZoom = (factor: number) => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const offset = refs.camera.position.clone().sub(refs.controls.target);
    offset.multiplyScalar(factor);
    if (offset.length() >= 9 && offset.length() <= 54) {
      refs.camera.position.copy(refs.controls.target).add(offset);
      refs.controls.update();
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            3D Virtual Farm Digital Twin
          </h2>
          <p className="text-xs text-slate-500 dark:text-emerald-200/75">
            Click any agricultural zone or ESP32 beacon in 3D space to inspect live telemetry, crop stress &amp; sprinkler simulation.
          </p>
        </div>

        {/* Quick Zone Tabs with Edit Crop button per zone */}
        <div className="flex flex-wrap gap-2">
          {zones.map((z) => (
            <div
              key={z.id}
              className={`inline-flex items-center overflow-hidden rounded-xl text-xs font-semibold transition ${
                z.id === selectedZoneId
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-white text-slate-700 ring-1 ring-emerald-200 hover:bg-emerald-50 dark:bg-emerald-900/40 dark:text-emerald-100 dark:ring-emerald-700'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectZone(z.id)}
                className="px-3 py-1.5"
              >
                {z.id.toUpperCase()} • {z.crop_type}
              </button>
              <button
                type="button"
                title={`Edit Crop for ${z.name}`}
                onClick={() => {
                  onSelectZone(z.id);
                  setCropError(null);
                  setEditingCropZoneId(z.id);
                }}
                className={`inline-flex items-center gap-1 border-l px-2 py-1.5 text-[11px] transition ${
                  z.id === selectedZoneId
                    ? 'border-emerald-500 bg-emerald-700/60 text-white hover:bg-emerald-700'
                    : 'border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-200'
                }`}
              >
                <Pencil className="h-3 w-3" />
                Edit Crop
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 3D Canvas Viewport */}
        <div className="relative overflow-hidden rounded-2xl border border-emerald-200 bg-emerald-50 shadow-md dark:border-emerald-800/70 dark:bg-emerald-950 lg:col-span-8">
          <div ref={mountRef} className="h-[460px] w-full cursor-grab active:cursor-grabbing md:h-[540px]" />

          {/* Floating Camera Controls */}
          <div className="absolute left-3.5 top-3.5 flex flex-wrap items-center gap-1.5 rounded-xl bg-white/85 p-1.5 shadow-sm backdrop-blur-md dark:bg-emerald-950/85">
            <button
              onClick={() => setCameraPreset('iso')}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-emerald-100 dark:text-emerald-100 dark:hover:bg-emerald-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Isometric
            </button>
            <button
              onClick={() => setCameraPreset('top')}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-emerald-100 dark:text-emerald-100 dark:hover:bg-emerald-800"
            >
              <Compass className="h-3.5 w-3.5" />
              Top-Down
            </button>
            <button
              onClick={() => setCameraPreset('focus')}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-800"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Focus Zone
            </button>
            <div className="mx-1 h-4 w-px bg-slate-300 dark:bg-emerald-700" />
            <button
              onClick={() => adjustZoom(0.84)}
              title="Zoom In"
              className="rounded-lg p-1 text-slate-700 hover:bg-emerald-100 dark:text-emerald-100 dark:hover:bg-emerald-800"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => adjustZoom(1.18)}
              title="Zoom Out"
              className="rounded-lg p-1 text-slate-700 hover:bg-emerald-100 dark:text-emerald-100 dark:hover:bg-emerald-800"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* 3D Legend */}
          <div className="absolute bottom-3.5 left-3.5 flex flex-wrap items-center gap-3 rounded-xl bg-white/85 px-3 py-2 text-[11px] font-medium text-slate-700 shadow-sm backdrop-blur-md dark:bg-emerald-950/85 dark:text-emerald-100">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Healthy Crop
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-lime-500" /> Mild Stress
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-600" /> Critical Stress
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Active Sprinkler
            </span>
          </div>
        </div>

        {/* Selected Zone Inspector & Condition Simulator */}
        {selectedZone && (
          <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-900/30 lg:col-span-4">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-800 dark:text-emerald-200">
                    <Radio className="h-3 w-3" />
                    {selectedZone.esp32_node_id}
                  </span>
                  <h3 className="mt-1.5 font-display text-lg font-bold text-slate-900 dark:text-white">
                    {selectedZone.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-emerald-200/75">
                    {selectedZone.crop_type} • {selectedZone.area_acres} Acres • {selectedZone.soil_type}
                  </p>
                </div>
                <img
                  src={selectedZone.camera_image}
                  alt="ESP32-CAM Zone Leaf"
                  className="h-14 w-14 rounded-xl object-cover ring-1 ring-emerald-200 dark:ring-emerald-700"
                />
              </div>

              {/* Active Crop Details & Edit Crop Button */}
              <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3 text-xs dark:border-emerald-800/60 dark:bg-emerald-950/60">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                      {selectedZone.crop_category}
                    </span>
                    <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {selectedZone.crop_type}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCropError(null);
                      setEditingCropZoneId(
                        editingCropZoneId === selectedZone.id ? null : selectedZone.id
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-xs transition hover:bg-emerald-500"
                  >
                    <Pencil className="h-3 w-3" />
                    Edit Crop
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-emerald-100/80">
                  <span>Duration: <b>{selectedZone.growing_duration}</b></span>
                  <span>Harvest: <b>{selectedZone.expected_harvest_period}</b></span>
                </div>
              </div>

              {cropSavedBanner && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-200">
                  {cropSavedBanner}
                </div>
              )}

              {cropError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
                  {cropError}
                </div>
              )}

              {editingCropZoneId === selectedZone.id && (
                <CropManagementPanel
                  zone={selectedZone}
                  crops={crops}
                  saving={savingCropZoneId === selectedZone.id}
                  onSave={async (zoneId, newCrop) => {
                    try {
                      setCropError(null);
                      await onUpdateZoneCrop(zoneId, newCrop);
                      setEditingCropZoneId(null);
                      setCropSavedBanner(`Updated ${selectedZone.name} to ${newCrop}. 3D crop models refreshed!`);
                      window.setTimeout(() => setCropSavedBanner(null), 4000);
                    } catch (err) {
                      setCropError(err instanceof Error ? err.message : 'Failed to update crop');
                    }
                  }}
                  onCancel={() => setEditingCropZoneId(null)}
                />
              )}

              {/* Zone Live Sensor Metrics */}
              <div className="grid grid-cols-2 gap-2.5">
                <MetricBox
                  icon={<Droplets className="h-4 w-4 text-sky-500" />}
                  label="Soil Moisture"
                  value={`${selectedZone.latest_reading?.soil_moisture ?? '--'}%`}
                  sub={`Target ${selectedZone.moisture_min}–${selectedZone.moisture_max}%`}
                />
                <MetricBox
                  icon={<Thermometer className="h-4 w-4 text-amber-500" />}
                  label="Temperature"
                  value={`${selectedZone.latest_reading?.temperature ?? '--'}°C`}
                  sub="DHT22 Canopy"
                />
                <MetricBox
                  icon={<Wind className="h-4 w-4 text-teal-500" />}
                  label="Air Humidity"
                  value={`${selectedZone.latest_reading?.humidity ?? '--'}%`}
                  sub="Relative RH"
                />
                <MetricBox
                  icon={<FlaskConical className="h-4 w-4 text-violet-500" />}
                  label="Soil pH"
                  value={`${selectedZone.latest_reading?.soil_ph ?? '--'}`}
                  sub="Optimal 5.8–7.2"
                />
              </div>

              {/* Crop Health Status Bar */}
              <div className="rounded-xl bg-stone-50 p-3.5 dark:bg-emerald-950/60">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-emerald-100">
                    <Leaf className="h-4 w-4 text-emerald-500" />
                    Crop Health Index
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-300">
                    {selectedZone.crop_health.score}% ({selectedZone.crop_health.status})
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-emerald-900">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      selectedZone.crop_health.score >= 82
                        ? 'bg-emerald-500'
                        : selectedZone.crop_health.score >= 62
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                    }`}
                    style={{ width: `${selectedZone.crop_health.score}%` }}
                  />
                </div>
                {selectedZone.crop_health.stress_reasons.length > 0 && (
                  <p className="mt-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                    Stress factors: {selectedZone.crop_health.stress_reasons.join(', ')}
                  </p>
                )}
              </div>

              {/* Irrigation Control */}
              <button
                disabled={busyZoneId === selectedZone.id}
                onClick={() => onToggleIrrigation(selectedZone.id, !selectedZone.irrigation_active)}
                className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm transition disabled:opacity-50 ${
                  selectedZone.irrigation_active
                    ? 'bg-sky-600 text-white hover:bg-sky-500'
                    : 'bg-emerald-600 text-white hover:bg-emerald-500'
                }`}
              >
                <Power className="h-4 w-4" />
                {selectedZone.irrigation_active
                  ? 'Stop Zone Irrigation Sprinklers'
                  : 'Activate Zone Irrigation Sprinklers'}
              </button>

              {/* Real-world condition simulator inside 3D Twin */}
              <div className="border-t border-emerald-100 pt-3 dark:border-emerald-800/60">
                <button
                  onClick={() => setShowSimDrawer(!showSimDrawer)}
                  className="flex w-full items-center justify-between text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Sliders className="h-3.5 w-3.5" />
                    Simulate Zone Field Conditions
                  </span>
                  <Eye className="h-3.5 w-3.5" />
                </button>

                {showSimDrawer && (
                  <div className="mt-3 space-y-2.5 rounded-xl bg-stone-50 p-3 text-xs dark:bg-emerald-950/60">
                    <div>
                      <div className="flex justify-between">
                        <span>Soil Moisture</span>
                        <b>{simMoisture}%</b>
                      </div>
                      <input
                        type="range"
                        min={12}
                        max={88}
                        value={simMoisture}
                        onChange={(e) => setSimMoisture(Number(e.target.value))}
                        className="w-full accent-emerald-600"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between">
                        <span>Temperature</span>
                        <b>{simTemp}°C</b>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={44}
                        value={simTemp}
                        onChange={(e) => setSimTemp(Number(e.target.value))}
                        className="w-full accent-amber-500"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between">
                        <span>Humidity</span>
                        <b>{simHum}%</b>
                      </div>
                      <input
                        type="range"
                        min={18}
                        max={95}
                        value={simHum}
                        onChange={(e) => setSimHum(Number(e.target.value))}
                        className="w-full accent-teal-500"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between">
                        <span>Soil pH</span>
                        <b>{simPh}</b>
                      </div>
                      <input
                        type="range"
                        min={4.5}
                        max={8.2}
                        step={0.1}
                        value={simPh}
                        onChange={(e) => setSimPh(Number(e.target.value))}
                        className="w-full accent-violet-500"
                      />
                    </div>
                    <button
                      onClick={() =>
                        onInjectCondition({
                          zone_id: selectedZone.id,
                          soil_moisture: simMoisture,
                          temperature: simTemp,
                          humidity: simHum,
                          soil_ph: simPh,
                          rainfall_mm: 0,
                        })
                      }
                      className="w-full rounded-lg bg-emerald-600 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      Apply to 3D Digital Twin
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const MetricBox: React.FC<{ icon: React.ReactNode; label: string; value: string; sub: string }> = ({
  icon,
  label,
  value,
  sub,
}) => (
  <div className="rounded-xl border border-emerald-100 bg-stone-50/80 p-2.5 dark:border-emerald-800/50 dark:bg-emerald-950/50">
    <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-emerald-200/75">
      {icon}
      {label}
    </div>
    <p className="mt-1 font-display text-base font-bold text-slate-900 dark:text-white">{value}</p>
    <p className="text-[10px] text-slate-400 dark:text-emerald-300/60">{sub}</p>
  </div>
);
