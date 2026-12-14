import * as THREE from 'three';

export interface CropPlantBuildResult {
  plantsGroup: THREE.Group;
  swayMeshes: THREE.Object3D[];
}

function createAccentMaterial(hex: number, roughness = 0.45): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: hex, roughness });
}

function buildSinglePlant(
  cropType: string,
  foliageMat: THREE.MeshStandardMaterial,
  zoneId: string,
  phase: number
): THREE.Group {
  const plant = new THREE.Group();
  plant.userData = { zoneId, phase };

  switch (cropType) {
    case 'Tomato': {
      // Bushy foliage + stake + red tomato fruits
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), foliageMat);
      bush.position.y = 0.56;
      bush.castShadow = true;
      plant.add(bush);

      const upper = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), foliageMat);
      upper.position.set(0.06, 0.85, -0.04);
      upper.castShadow = true;
      plant.add(upper);

      const fruitMat = createAccentMaterial(0xef4444, 0.35);
      const offsets: [number, number, number][] = [
        [0.24, 0.56, 0.16],
        [-0.22, 0.64, 0.15],
        [0.08, 0.72, -0.22],
      ];
      offsets.forEach(([fx, fy, fz]) => {
        const tomato = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), fruitMat);
        tomato.position.set(fx, fy, fz);
        plant.add(tomato);
      });
      break;
    }

    case 'Potato': {
      // Low soil-hugging mound + broad leafy clusters
      const stemMat = createAccentMaterial(0x5b3e29, 0.9);
      const mound = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), stemMat);
      mound.position.y = 0.14;
      plant.add(mound);

      for (let i = 0; i < 4; i++) {
        const angle = (i / 4) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.21, 0), foliageMat);
        leaf.position.set(Math.cos(angle) * 0.15, 0.44 + (i % 2) * 0.08, Math.sin(angle) * 0.15);
        leaf.castShadow = true;
        plant.add(leaf);
      }
      break;
    }

    case 'Onion': {
      // Pale bulb base + tall slender tubular green shoots
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), createAccentMaterial(0xf5ebe0, 0.6));
      bulb.position.y = 0.24;
      plant.add(bulb);

      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const shoot = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.72, 6), foliageMat);
        shoot.position.set(Math.cos(angle) * 0.06, 0.58, Math.sin(angle) * 0.06);
        shoot.rotation.z = Math.cos(angle) * 0.18;
        shoot.rotation.x = Math.sin(angle) * 0.18;
        shoot.castShadow = true;
        plant.add(shoot);
      }
      break;
    }

    case 'Carrot': {
      // Orange root crown peeking from soil + feathery fern tops
      const rootTop = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.22, 8), createAccentMaterial(0xf97316, 0.5));
      rootTop.rotation.x = Math.PI;
      rootTop.position.y = 0.22;
      plant.add(rootTop);

      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.48, 5), foliageMat);
        frond.position.set(Math.cos(angle) * 0.11, 0.48, Math.sin(angle) * 0.11);
        frond.rotation.z = -Math.cos(angle) * 0.35;
        frond.rotation.x = Math.sin(angle) * 0.35;
        frond.castShadow = true;
        plant.add(frond);
      }
      break;
    }

    case 'Cabbage': {
      // Dense spherical layered cabbage head + outer wrapper leaves
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), foliageMat);
      head.scale.set(1.05, 0.88, 1.05);
      head.position.y = 0.42;
      head.castShadow = true;
      plant.add(head);

      const wrapperMat = createAccentMaterial(0x15803d, 0.8);
      for (let i = 0; i < 4; i++) {
        const angle = (i / 4) * Math.PI * 2 + 0.4;
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.22), wrapperMat);
        leaf.position.set(Math.cos(angle) * 0.28, 0.3, Math.sin(angle) * 0.28);
        leaf.rotation.y = -angle;
        leaf.rotation.z = 0.25;
        plant.add(leaf);
      }
      break;
    }

    case 'Cauliflower': {
      // Creamy white curd dome surrounded by upright green wrapper leaves
      const curd = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 1), createAccentMaterial(0xfef3c7, 0.75));
      curd.position.y = 0.42;
      curd.castShadow = true;
      plant.add(curd);

      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.46, 5), foliageMat);
        leaf.position.set(Math.cos(angle) * 0.26, 0.4, Math.sin(angle) * 0.26);
        leaf.rotation.z = -Math.cos(angle) * 0.42;
        leaf.rotation.x = Math.sin(angle) * 0.42;
        leaf.castShadow = true;
        plant.add(leaf);
      }
      break;
    }

    case 'Brinjal': {
      // Medium bushy canopy + glossy deep purple eggplants
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35, 0), foliageMat);
      bush.position.y = 0.56;
      bush.castShadow = true;
      plant.add(bush);

      const eggplantMat = createAccentMaterial(0x6b21a8, 0.25);
      const pts: [number, number, number][] = [
        [0.2, 0.46, 0.16],
        [-0.18, 0.5, -0.14],
      ];
      pts.forEach(([ex, ey, ez]) => {
        const fruit = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.14, 4, 8), eggplantMat);
        fruit.position.set(ex, ey, ez);
        plant.add(fruit);
      });
      break;
    }

    case 'Green Chilli': {
      // Slender upright bush + hanging bright green/red chilli pods
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.72, 7), foliageMat);
      canopy.position.y = 0.58;
      canopy.castShadow = true;
      plant.add(canopy);

      const podMat = createAccentMaterial(0x22c55e, 0.3);
      const redPodMat = createAccentMaterial(0xdc2626, 0.3);
      [
        [0.2, 0.48, 0.1, false],
        [-0.18, 0.54, 0.14, true],
        [0.08, 0.5, -0.2, false],
      ].forEach(([px, py, pz, isRed]) => {
        const pod = new THREE.Mesh(
          new THREE.ConeGeometry(0.035, 0.18, 6),
          isRed ? redPodMat : podMat
        );
        pod.rotation.x = Math.PI;
        pod.position.set(px as number, py as number, pz as number);
        plant.add(pod);
      });
      break;
    }

    case 'Sweet Corn': {
      // Tall corn stalk + golden cob + tassel
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 1.25, 7), foliageMat);
      stalk.position.y = 0.82;
      stalk.castShadow = true;
      plant.add(stalk);

      const leaves = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.85, 7), foliageMat);
      leaves.position.y = 0.85;
      leaves.castShadow = true;
      plant.add(leaves);

      const cob = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.16, 4, 6), createAccentMaterial(0xfacc15, 0.5));
      cob.position.set(0.16, 0.72, 0.06);
      cob.rotation.z = -0.35;
      plant.add(cob);

      const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 5), createAccentMaterial(0xfde047, 0.6));
      tassel.position.y = 1.5;
      plant.add(tassel);
      break;
    }

    case 'Soybean': {
      // Dense rounded legume mounds
      for (let i = 0; i < 3; i++) {
        const cl = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 7), foliageMat);
        cl.position.set((i - 1) * 0.14, 0.42 + (i === 1 ? 0.12 : 0), (i % 2 === 0 ? 1 : -1) * 0.08);
        cl.castShadow = true;
        plant.add(cl);
      }
      break;
    }

    case 'Bell Pepper': {
      // Compact glossy bush + red/yellow bell pepper pods
      const bush = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.75, 6), foliageMat);
      bush.position.y = 0.58;
      bush.castShadow = true;
      plant.add(bush);

      const redPep = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.14), createAccentMaterial(0xef4444, 0.3));
      redPep.position.set(0.18, 0.48, 0.14);
      plant.add(redPep);

      const yelPep = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.13), createAccentMaterial(0xfacc15, 0.3));
      yelPep.position.set(-0.16, 0.52, -0.12);
      plant.add(yelPep);
      break;
    }

    case 'Cucumber': {
      // Low trailing vine mat + elongated green cucumbers
      const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.22, 8), foliageMat);
      vine.position.y = 0.32;
      vine.castShadow = true;
      plant.add(vine);

      const cucMat = createAccentMaterial(0x15803d, 0.35);
      const cuc1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.24, 4, 8), cucMat);
      cuc1.rotation.z = Math.PI / 2;
      cuc1.position.set(0.14, 0.42, 0.18);
      plant.add(cuc1);

      const cuc2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.22, 4, 8), cucMat);
      cuc2.rotation.x = Math.PI / 2;
      cuc2.position.set(-0.18, 0.4, -0.1);
      plant.add(cuc2);
      break;
    }

    case 'Spinach': {
      // Flat rosette clusters of dark green leaves
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 5), foliageMat);
        leaf.scale.set(1.2, 0.38, 0.85);
        leaf.position.set(Math.cos(angle) * 0.16, 0.28, Math.sin(angle) * 0.16);
        leaf.rotation.y = -angle;
        leaf.castShadow = true;
        plant.add(leaf);
      }
      break;
    }

    case 'Lettuce': {
      // Crisp ruffled spherical lettuce rosette
      const core = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 1), foliageMat);
      core.scale.set(1.15, 0.72, 1.15);
      core.position.y = 0.35;
      core.castShadow = true;
      plant.add(core);
      break;
    }

    case 'Rice': {
      // Paddy water sheen + upright slender rice tillers with pale golden panicles
      const waterPatch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.04, 10),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, roughness: 0.15 })
      );
      waterPatch.position.y = 0.22;
      plant.add(waterPatch);

      const grainMat = createAccentMaterial(0xeadb78, 0.65);
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.78, 5), foliageMat);
        stalk.position.set(Math.cos(angle) * 0.1, 0.6, Math.sin(angle) * 0.1);
        stalk.rotation.z = -Math.cos(angle) * 0.12;
        stalk.castShadow = true;
        plant.add(stalk);

        const panicle = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.2, 5), grainMat);
        panicle.position.set(Math.cos(angle) * 0.14, 1.0, Math.sin(angle) * 0.14);
        panicle.rotation.z = -Math.cos(angle) * 0.32;
        plant.add(panicle);
      }
      break;
    }

    case 'Wheat': {
      // Slender erect stems topped with golden wheat ears
      const earMat = createAccentMaterial(0xeab308, 0.6);
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.85, 5), foliageMat);
        stem.position.set(Math.cos(angle) * 0.1, 0.62, Math.sin(angle) * 0.1);
        stem.castShadow = true;
        plant.add(stem);

        const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.18, 4, 6), earMat);
        ear.position.set(Math.cos(angle) * 0.1, 1.08, Math.sin(angle) * 0.1);
        plant.add(ear);
      }
      break;
    }

    default: {
      const fallback = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35, 0), foliageMat);
      fallback.position.y = 0.6;
      fallback.castShadow = true;
      plant.add(fallback);
    }
  }

  return plant;
}

export function buildZoneCropPlants(
  zoneId: string,
  cropType: string,
  width: number,
  depth: number,
  foliageMat: THREE.MeshStandardMaterial
): CropPlantBuildResult {
  const plantsGroup = new THREE.Group();
  plantsGroup.userData = { zoneId };
  const swayMeshes: THREE.Object3D[] = [];

  const rowCount = 4;
  const plantsPerRow = 7;

  for (let r = 0; r < rowCount; r++) {
    const rz = -depth / 2 + 1.5 + r * ((depth - 3.0) / (rowCount - 1));
    for (let p = 0; p < plantsPerRow; p++) {
      const px = -width / 2 + 1.5 + p * ((width - 3.0) / (plantsPerRow - 1));
      const phase = r * 0.7 + p * 0.45;
      const plant = buildSinglePlant(cropType, foliageMat, zoneId, phase);
      plant.position.set(px, 0.28, rz);
      plantsGroup.add(plant);
      swayMeshes.push(plant);
    }
  }

  // Keep polyhouse translucent cover for Zone D
  if (zoneId === 'zone-d') {
    const archMat = new THREE.MeshStandardMaterial({
      color: 0xd1fae5,
      transparent: true,
      opacity: 0.15,
      roughness: 0.15,
      side: THREE.DoubleSide,
    });
    const canopy = new THREE.Mesh(
      new THREE.CylinderGeometry(depth / 2.1, depth / 2.1, width - 0.6, 16, 1, true, 0, Math.PI),
      archMat
    );
    canopy.rotation.z = Math.PI / 2;
    canopy.position.set(0, 0.35, 0);
    plantsGroup.add(canopy);
  }

  return { plantsGroup, swayMeshes };
}

export function disposeGroupChildren(group: THREE.Group, sharedFoliageMat: THREE.Material) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => {
            if (m !== sharedFoliageMat) m.dispose();
          });
        } else if (mesh.material && mesh.material !== sharedFoliageMat) {
          mesh.material.dispose();
        }
      }
    });
  }
}
