/**
 * Docker command types for runon deployment
 */

/**
 * Container run options
 */
export interface ContainerRunOptions {
  /** Container name */
  name: string;
  /** Docker image with tag */
  image: string;
  /** Environment variables */
  env?: Record<string, string>;
  /** Port mappings (host:container) */
  ports?: string[];
  /** Volume mounts (host:container) */
  volumes?: string[];
  /** Docker labels */
  labels?: Record<string, string>;
  /** Network to connect to */
  network?: string;
  /** Run in detached mode */
  detach?: boolean;
  /** Remove container when it exits */
  rm?: boolean;
  /** Restart policy */
  restart?: 'no' | 'always' | 'unless-stopped' | 'on-failure';
  /** Health check command */
  healthCheck?: {
    cmd: string;
    interval?: string;
    timeout?: string;
    retries?: number;
    startPeriod?: string;
  };
  /** Additional docker run arguments */
  extraArgs?: string[];
}

/**
 * Registry login options
 */
export interface RegistryLoginOptions {
  server?: string;
  username: string;
  password: string;
}

/**
 * Container status from docker ps
 */
export interface ContainerStatus {
  id: string;
  name: string;
  image: string;
  status: string;
  ports: string;
  created: string;
}

/**
 * Docker command result
 */
export interface DockerCommandResult {
  success: boolean;
  output: string;
  error?: string;
}
