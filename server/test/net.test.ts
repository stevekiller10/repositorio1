import { describe, expect, it } from 'vitest';
import { lanAddresses } from '../src/net';

const nic = (address: string, internal = false, family: 'IPv4' | 'IPv6' = 'IPv4') =>
  ({ address, internal, family, netmask: '', mac: '', cidr: null }) as never;

describe('lanAddresses', () => {
  it('prefiere la red real sobre los adaptadores virtuales', () => {
    const ips = lanAddresses({
      'VirtualBox Host-Only Network': [nic('192.168.56.1')],
      'vEthernet (WSL)': [nic('172.28.0.1')],
      'Wi-Fi': [nic('192.168.100.60')],
    });
    expect(ips[0]).toBe('192.168.100.60');
    expect(ips).toHaveLength(3);
  });

  it('descarta loopback, IPv6 y enlace local', () => {
    const ips = lanAddresses({
      lo: [nic('127.0.0.1', true)],
      eth0: [nic('fe80::1', false, 'IPv6'), nic('169.254.10.2'), nic('10.0.0.5')],
    });
    expect(ips).toEqual(['10.0.0.5']);
  });

  it('reconoce 192.168.56.x como virtual aunque el nombre no lo diga', () => {
    const ips = lanAddresses({ 'Ethernet 2': [nic('192.168.56.1')], Ethernet: [nic('10.1.1.8')] });
    expect(ips[0]).toBe('10.1.1.8');
  });
});
