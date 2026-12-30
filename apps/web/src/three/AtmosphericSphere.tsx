import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Float } from '@react-three/drei';
import * as THREE from 'three';
import type { WeatherConditionGroup } from '@atmos/shared';
import { AtmosphericSphereFallback } from './AtmosphericSphereFallback';

interface SphereProps {
  conditionGroup?: WeatherConditionGroup;
  aqiValue?: number | null;
  isDay?: boolean;
  reducedMotion?: boolean;
}

class WebGLErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function canUseWebGL(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

function getAtmosphericPalette(
  conditionGroup: WeatherConditionGroup,
  aqiValue: number | null,
  isDay: boolean
) {
  const isPoorAir = typeof aqiValue === 'number' && aqiValue > 150;
  const isRain =
    conditionGroup === 'rain' ||
    conditionGroup === 'heavy_rain' ||
    conditionGroup === 'drizzle' ||
    conditionGroup === 'thunderstorm';

  if (isPoorAir) {
    return {
      core: '#FF785B',
      emissive: '#FF5A36',
      ringTint: '#B9A69E',
      particleColor: '#FF987E',
      intensity: 1.4
    };
  }
  if (isRain) {
    return {
      core: '#91B6E5',
      emissive: '#5B94DC',
      ringTint: '#C8D8EC',
      particleColor: '#B8D4F5',
      intensity: 1.3
    };
  }
  if (!isDay) {
    return {
      core: '#C7EA46',
      emissive: '#9BC227',
      ringTint: '#65788C',
      particleColor: '#D5FA52',
      intensity: 1.1
    };
  }
  return {
    core: '#D5FA52',
    emissive: '#C3F227',
    ringTint: '#D8E2E8',
    particleColor: '#E4FF7E',
    intensity: 1.5
  };
}

function OrbitalAssembly({
  conditionGroup = 'partly_cloudy',
  aqiValue = 42,
  isDay = true,
  reducedMotion = false
}: SphereProps) {
  const groupRef = useRef<THREE.Group>(null);
  const tiltedRingRef = useRef<THREE.Group>(null);
  const satOneRef = useRef<THREE.Mesh>(null);
  const satTwoRef = useRef<THREE.Mesh>(null);
  const particlesRef = useRef<THREE.Points>(null);
  const [hovered, setHovered] = useState(false);

  const { pointer } = useThree();
  const palette = useMemo(
    () => getAtmosphericPalette(conditionGroup, aqiValue ?? null, isDay),
    [conditionGroup, aqiValue, isDay]
  );

  const isRain =
    conditionGroup === 'rain' ||
    conditionGroup === 'heavy_rain' ||
    conditionGroup === 'drizzle' ||
    conditionGroup === 'thunderstorm';

  const particlePositions = useMemo(() => {
    const count = 90;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 * 3;
      const radius = 1.6 + ((i * 37) % 100) / 55;
      arr[i * 3] = Math.cos(angle) * radius;
      arr[i * 3 + 1] = (((i * 53) % 100) / 100 - 0.5) * 2.2;
      arr[i * 3 + 2] = Math.sin(angle) * radius * 0.6;
    }
    return arr;
  }, []);

  const tickDashes = useMemo(() => {
    const items: Array<{ angle: number }> = [];
    const total = 44;
    for (let i = 0; i < total; i++) {
      items.push({ angle: (i / total) * Math.PI * 2 });
    }
    return items;
  }, []);

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    const speed = reducedMotion ? 0 : hovered ? 0.35 : 0.16;

    // Gentle pointer-responsive tilt + slow rotation
    const targetRotX = reducedMotion ? 0.08 : pointer.y * 0.22 + 0.08;
    const targetRotY = reducedMotion
      ? 0.2
      : pointer.x * 0.32 + state.clock.elapsedTime * speed * 0.45;

    groupRef.current.rotation.x = THREE.MathUtils.lerp(
      groupRef.current.rotation.x,
      targetRotX,
      0.06
    );
    groupRef.current.rotation.y = THREE.MathUtils.lerp(
      groupRef.current.rotation.y,
      targetRotY,
      0.06
    );

    if (!reducedMotion) {
      const t = state.clock.elapsedTime;
      if (tiltedRingRef.current) {
        tiltedRingRef.current.rotation.z = Math.sin(t * 0.35) * 0.05 - 0.14;
      }
      if (satOneRef.current && satTwoRef.current) {
        const a1 = t * 0.55;
        const a2 = a1 + Math.PI;
        satOneRef.current.position.set(Math.cos(a1) * 1.95, 0, Math.sin(a1) * 1.95);
        satTwoRef.current.position.set(Math.cos(a2) * 1.95, 0, Math.sin(a2) * 1.95);
      }
      if (particlesRef.current) {
        particlesRef.current.rotation.y += delta * 0.06;
        if (isRain) {
          const posAttr = particlesRef.current.geometry.attributes
            .position as THREE.BufferAttribute;
          for (let i = 0; i < posAttr.count; i++) {
            let y = posAttr.getY(i) - delta * 0.85;
            if (y < -1.2) y = 1.2;
            posAttr.setY(i, y);
          }
          posAttr.needsUpdate = true;
        }
      }
    }
  });

  return (
    <group
      ref={groupRef}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      {/* Translucent Glowing Core Sphere */}
      <Float speed={reducedMotion ? 0 : 1.6} rotationIntensity={0.2} floatIntensity={0.25}>
        <mesh castShadow>
          <sphereGeometry args={[0.62, 48, 48]} />
          <meshPhysicalMaterial
            color={palette.core}
            emissive={palette.emissive}
            emissiveIntensity={hovered ? palette.intensity * 1.25 : palette.intensity}
            roughness={0.14}
            metalness={0.08}
            transmission={0.35}
            thickness={0.9}
            ior={1.42}
            clearcoat={0.9}
          />
        </mesh>

        {/* Subtle outer atmospheric shell */}
        <mesh>
          <sphereGeometry args={[0.74, 36, 36]} />
          <meshPhysicalMaterial
            color="#FFFFFF"
            transparent
            opacity={conditionGroup === 'cloudy' || conditionGroup === 'fog' ? 0.24 : 0.11}
            roughness={0.2}
            transmission={0.7}
            depthWrite={false}
          />
        </mesh>
      </Float>

      {/* Vertical Glass/Titanium Meridian Ring */}
      <group rotation={[0.08, 0.18, 0]}>
        <mesh>
          <torusGeometry args={[1.56, 0.085, 24, 96]} />
          <meshPhysicalMaterial
            color={palette.ringTint}
            roughness={0.12}
            metalness={0.28}
            transmission={0.62}
            thickness={0.4}
            ior={1.48}
            clearcoat={1}
          />
        </mesh>
        {/* Fine inner tick marks */}
        {tickDashes.map((tick, idx) => (
          <mesh
            key={idx}
            position={[Math.cos(tick.angle) * 1.38, Math.sin(tick.angle) * 1.38, 0]}
            rotation={[0, 0, tick.angle]}
          >
            <boxGeometry args={[0.04, 0.015, 0.015]} />
            <meshBasicMaterial color="#F9F9F5" transparent opacity={0.75} />
          </mesh>
        ))}
      </group>

      {/* Tilted Orbital Ring with Satellite Spheres */}
      <group ref={tiltedRingRef} rotation={[1.34, 0.04, -0.14]}>
        <mesh>
          <torusGeometry args={[1.95, 0.072, 24, 108]} />
          <meshPhysicalMaterial
            color="#E8EDF2"
            roughness={0.1}
            metalness={0.25}
            transmission={0.72}
            thickness={0.35}
            ior={1.5}
            clearcoat={1}
          />
        </mesh>
        {/* Thin citron energy rail */}
        <mesh>
          <torusGeometry args={[2.03, 0.01, 12, 108]} />
          <meshBasicMaterial color={palette.core} transparent opacity={0.85} />
        </mesh>

        {/* Orbiting metallic glass spheres */}
        <mesh ref={satOneRef} position={[1.95, 0, 0]}>
          <sphereGeometry args={[0.17, 32, 32]} />
          <meshPhysicalMaterial
            color="#718398"
            metalness={0.75}
            roughness={0.14}
            clearcoat={1}
          />
        </mesh>
        <mesh ref={satTwoRef} position={[-1.95, 0, 0]}>
          <sphereGeometry args={[0.15, 32, 32]} />
          <meshPhysicalMaterial
            color="#9EAAB7"
            metalness={0.8}
            roughness={0.12}
            clearcoat={1}
          />
        </mesh>
      </group>

      {/* Atmospheric Particles */}
      <points ref={particlesRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[particlePositions, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          color={palette.particleColor}
          size={isRain ? 0.038 : 0.028}
          transparent
          opacity={0.72}
          sizeAttenuation
        />
      </points>
    </group>
  );
}

export function AtmosphericSphere(props: SphereProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  const [webglReady] = useState(() => canUseWebGL());

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (!webglReady) {
    return (
      <div ref={containerRef} className="h-full w-full">
        <AtmosphericSphereFallback {...props} />
      </div>
    );
  }

  return (
    <div ref={containerRef} className="h-full w-full">
      <WebGLErrorBoundary fallback={<AtmosphericSphereFallback {...props} />}>
        <Canvas
          dpr={[1, 2]}
          frameloop={inView ? 'always' : 'demand'}
          camera={{ position: [0, 0.25, 5.1], fov: 38 }}
          gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        >
          <ambientLight intensity={0.7} />
          <directionalLight position={[-4, 5, 4]} intensity={1.8} color="#FFFFFF" />
          <pointLight position={[0, 0, 1.5]} intensity={2.2} color="#D5FA52" distance={6} />
          <Suspense fallback={null}>
            <OrbitalAssembly {...props} />
            <Environment preset="studio" environmentIntensity={0.65} />
          </Suspense>
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
