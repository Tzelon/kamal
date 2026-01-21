/**
 * Deployment types
 */

import type { NormalizedServer } from '../config/types.ts';

/**
 * Deployment options
 */
export interface DeployOptions {
  /** Only deploy to servers with this role */
  role?: string;
  /** Path to SSH private key */
  privateKeyPath?: string;
  /** Skip health check */
  skipHealthCheck?: boolean;
  /** Health check timeout in ms */
  healthCheckTimeout?: number;
  /** Keep old container after deployment */
  keepOldContainer?: boolean;
}

/**
 * Single server deployment result
 */
export interface ServerDeployResult {
  server: NormalizedServer;
  success: boolean;
  containerId?: string;
  error?: Error;
  steps: DeployStep[];
}

/**
 * Deployment step
 */
export interface DeployStep {
  name: string;
  success: boolean;
  duration: number;
  output?: string;
  error?: string;
}

/**
 * Overall deployment result
 */
export interface DeploymentResult {
  success: boolean;
  results: ServerDeployResult[];
  totalDuration: number;
}
