import os from 'node:os';

type Interfaces = NodeJS.Dict<os.NetworkInterfaceInfo[]>;

// Adaptadores que casi nunca son la red a la que se conectan los estudiantes.
const VIRTUAL_NAME =
  /virtual|vmware|vbox|vethernet|hyper-v|docker|wsl|loopback|tailscale|zerotier|bluetooth/i;

function isPrivateLan(ip: string): boolean {
  const [a = 0, b = 0] = ip.split('.').map(Number);
  return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

/**
 * Direcciones IPv4 por las que se puede entrar al juego, la más probable primero:
 * se descartan las de enlace local (169.254.x.x) y se dejan al final los adaptadores
 * virtuales (VirtualBox, VMware, Hyper-V, Docker, WSL), que no son la red del campus.
 */
export function lanAddresses(interfaces: Interfaces = os.networkInterfaces()): string[] {
  const found: { ip: string; virtual: boolean; private: boolean }[] = [];
  for (const [name, list] of Object.entries(interfaces)) {
    for (const ni of list ?? []) {
      if (ni.family !== 'IPv4' || ni.internal || ni.address.startsWith('169.254.')) continue;
      found.push({
        ip: ni.address,
        // VirtualBox usa 192.168.56.x por defecto aunque el nombre del adaptador no lo diga.
        virtual: VIRTUAL_NAME.test(name) || ni.address.startsWith('192.168.56.'),
        private: isPrivateLan(ni.address),
      });
    }
  }
  found.sort(
    (a, b) => Number(a.virtual) - Number(b.virtual) || Number(b.private) - Number(a.private),
  );
  return found.map((f) => f.ip);
}
