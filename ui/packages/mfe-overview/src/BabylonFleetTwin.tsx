import { useEffect, useRef, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import { ActionManager } from '@babylonjs/core/Actions/actionManager';
import { ExecuteCodeAction } from '@babylonjs/core/Actions/directActions';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import '@babylonjs/core/Culling/ray';
import { Engine } from '@babylonjs/core/Engines/engine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Scene } from '@babylonjs/core/scene';
import { Badge } from '@hummingbird/design-system';
import type { ResolvedTheme } from '@hummingbird/shell';
import { overviewStyles } from './overview.stylex';
import type { FleetClusterNode } from './overviewFixtures';

export interface BabylonFleetTwinProps {
  clusters: FleetClusterNode[];
  theme: ResolvedTheme;
  selectedClusterId: string | null;
  onSelectCluster: (cluster: FleetClusterNode) => void;
}

function isJsdomEnvironment(): boolean {
  return typeof navigator !== 'undefined' && /\bjsdom\b/i.test(navigator.userAgent);
}

function hasWebGLContext(): boolean {
  if (isJsdomEnvironment() || typeof document === 'undefined') {
    return false;
  }
  try {
    const probe = document.createElement('canvas');
    return Boolean(
      probe.getContext('webgl2', { antialias: true }) ||
        probe.getContext('webgl', { antialias: true }),
    );
  } catch {
    return false;
  }
}

function healthHex(health: FleetClusterNode['health']): string {
  if (health === 'critical') return '#EF4444';
  if (health === 'degraded') return '#F59E0B';
  return '#14B8A6';
}

export function BabylonFleetTwin({
  clusters,
  theme,
  selectedClusterId,
  onSelectCluster,
}: BabylonFleetTwinProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<Engine | null>(null);
  const onSelectRef = useRef(onSelectCluster);
  onSelectRef.current = onSelectCluster;

  const [webglUnavailable, setWebglUnavailable] = useState(false);

  useEffect(() => {
    return () => {
      const eng = engineRef.current;
      engineRef.current = null;
      if (eng) {
        try {
          eng.stopRenderLoop();
          eng.dispose();
        } catch {
          // Ignore WebGL context teardown errors.
        }
      }
    };
  }, []);

  useEffect(() => {
    if (webglUnavailable) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!engineRef.current && !hasWebGLContext()) {
      setWebglUnavailable(true);
      return;
    }

    let engine = engineRef.current;
    let scene: Scene | null = null;
    let resizeObserver: ResizeObserver | null = null;

    try {
      if (!engine) {
        engine = new Engine(canvas, true, {
          preserveDrawingBuffer: false,
          stencil: false,
          failIfMajorPerformanceCaveat: false,
        });
        engineRef.current = engine;
      }
      scene = new Scene(engine);
      scene.clearColor =
        theme === 'dark'
          ? new Color4(0x12 / 255, 0x14 / 255, 0x17 / 255, 1)
          : new Color4(0xf5 / 255, 0xf6 / 255, 0xf8 / 255, 1);

      const camera = new ArcRotateCamera(
        'fleet-camera',
        -Math.PI / 3,
        Math.PI / 3,
        14,
        Vector3.Zero(),
        scene,
      );
      camera.lowerRadiusLimit = 6;
      camera.upperRadiusLimit = 28;
      camera.attachControl(canvas, true);

      const hemi = new HemisphericLight('fleet-hemi', new Vector3(0, 1, 0), scene);
      hemi.intensity = theme === 'dark' ? 0.78 : 0.92;

      const dir = new DirectionalLight('fleet-dir', new Vector3(-0.6, -1, -0.4), scene);
      dir.intensity = 0.65;

      const count = Math.max(clusters.length, 1);
      const cols = Math.min(count, 3);
      const rows = Math.ceil(count / cols);
      const spacingX = 3.2;
      const spacingZ = 3.2;

      clusters.forEach((cluster, index) => {
        if (!scene) return;
        const col = index % cols;
        const row = Math.floor(index / cols);
        const x = (col - (cols - 1) / 2) * spacingX;
        const z = (row - (rows - 1) / 2) * spacingZ;
        const height = Math.max(1.4, Math.min(4.2, 1.4 + cluster.hosts / 140));

        const rack = CreateBox(
          `rack-${cluster.id}`,
          { width: 1.5, height, depth: 1.5 },
          scene,
        );
        rack.position = new Vector3(x, height / 2 - 1.2, z);

        const mat = new StandardMaterial(`mat-${cluster.id}`, scene);
        const baseColor = Color3.FromHexString(healthHex(cluster.health));
        mat.diffuseColor = baseColor;
        mat.emissiveColor =
          selectedClusterId === cluster.id ? baseColor.scale(0.45) : baseColor.scale(0.14);
        rack.material = mat;

        rack.actionManager = new ActionManager(scene);
        rack.actionManager.registerAction(
          new ExecuteCodeAction(ActionManager.OnPickTrigger, () => {
            onSelectRef.current(cluster);
          }),
        );
      });

      const reducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      engine.runRenderLoop(() => {
        if (!scene) return;
        if (!reducedMotion) {
          camera.alpha += 0.0018;
        }
        scene.render();
      });

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          engine?.resize();
        });
        resizeObserver.observe(canvas);
      }
    } catch {
      try {
        engine?.stopRenderLoop();
        scene?.dispose();
      } catch {
        // Ignore WebGL cleanup errors.
      }
      setWebglUnavailable(true);
      return;
    }

    return () => {
      resizeObserver?.disconnect();
      try {
        engine?.stopRenderLoop();
        scene?.dispose();
      } catch {
        // Ignore WebGL cleanup errors.
      }
    };
  }, [clusters, selectedClusterId, theme, webglUnavailable]);

  useEffect(() => {
    if (!webglUnavailable || isJsdomEnvironment()) return;
    const canvas2d = fallbackCanvasRef.current;
    if (!canvas2d) return;

    try {
      const ctx = canvas2d.getContext('2d');
      if (!ctx) return;

      const width = canvas2d.width;
      const height = canvas2d.height;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = theme === 'dark' ? '#181B20' : '#FFFFFF';
      ctx.fillRect(0, 0, width, height);

      const barGap = 14;
      const count = Math.max(clusters.length, 1);
      const barWidth = Math.max(24, (width - barGap * (count + 1)) / count);
      const maxHosts = Math.max(1, ...clusters.map((c) => c.hosts));

      clusters.forEach((cluster, idx) => {
        const barH = Math.max(18, Math.round((cluster.hosts / maxHosts) * (height - 34)));
        const x = barGap + idx * (barWidth + barGap);
        const y = height - barH - 18;
        ctx.fillStyle = healthHex(cluster.health);
        ctx.fillRect(x, y, barWidth, barH);
      });
    } catch {
      // Ignore 2D canvas draw errors in non-canvas test environments.
    }
  }, [clusters, theme, webglUnavailable]);

  return (
    <div {...stylex.props(overviewStyles.twinViewport)}>
      {webglUnavailable ? (
        <div
          data-testid="fleet-twin-2d-fallback"
          {...stylex.props(overviewStyles.fallbackWrap)}
        >
          <div {...stylex.props(overviewStyles.fallbackHeader)}>
            <Badge tone="warn">2D Fallback · WebGL unavailable</Badge>
            <span {...stylex.props(overviewStyles.clusterTileMeta)}>
              Click any cluster rack to inspect telemetry
            </span>
          </div>
          <canvas
            ref={fallbackCanvasRef}
            width={640}
            height={120}
            aria-label="2D Fleet Cluster Topology Canvas"
            {...stylex.props(overviewStyles.fallbackCanvas)}
          />
          <div {...stylex.props(overviewStyles.fallbackGrid)}>
            {clusters.map((cluster) => {
              const isSelected = cluster.id === selectedClusterId;
              return (
                <button
                  key={cluster.id}
                  type="button"
                  onClick={() => onSelectCluster(cluster)}
                  {...stylex.props(
                    overviewStyles.clusterTile,
                    isSelected && overviewStyles.clusterTileActive,
                  )}
                >
                  <span {...stylex.props(overviewStyles.clusterTileName)}>{cluster.name}</span>
                  <span {...stylex.props(overviewStyles.clusterTileMeta)}>
                    {cluster.region} · {cluster.hosts} hosts
                  </span>
                  <Badge
                    tone={
                      cluster.health === 'critical'
                        ? 'crit'
                        : cluster.health === 'degraded'
                          ? 'warn'
                          : 'ok'
                    }
                  >
                    {cluster.health} · {cluster.metricsPerSec.toLocaleString()}/s
                  </Badge>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          data-testid="fleet-twin-webgl-canvas"
          aria-label="3D Fleet Cluster Twin"
          {...stylex.props(overviewStyles.canvasEl)}
        />
      )}
    </div>
  );
}
