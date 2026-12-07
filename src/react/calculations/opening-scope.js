// Legacy combined switch remains compatible with saved projects and integrations.
export function openingSupplyEnabled(services, type) {
  return services?.openings !== false && services?.[type === 'window' ? 'windows' : 'doors'] !== false;
}
