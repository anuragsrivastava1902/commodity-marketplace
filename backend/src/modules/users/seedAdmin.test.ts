import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app';
import { createTestUser } from '../../../tests/helpers/factories';
import { prisma } from '../../config/prisma';
import { hashPassword } from '../auth/password';
import { parseAdminSettings, SeedError, seedAdmin } from './seedAdmin';

const settings = { phone: '9876501234', name: 'First Admin', password: 'strongpass1' };

const login = (phone: string, password: string) =>
  request(app).post('/api/v1/auth/login').send({ phone, password });

describe('seedAdmin', () => {
  it('creates an admin who can log in', async () => {
    const result = await seedAdmin(settings);

    expect(result).toEqual({ status: 'created', message: 'Admin created: ******1234' });
    const user = await prisma.user.findUniqueOrThrow({ where: { phone: settings.phone } });
    expect(user).toMatchObject({ name: 'First Admin', systemRole: 'ADMIN', isActive: true });
    expect(user.passwordHash).not.toContain(settings.password);
    const res = await login(settings.phone, settings.password);
    expect(res.status).toBe(200);
    expect(res.body.data.user.systemRole).toBe('ADMIN');
  });

  it('can be run again and again: still one user', async () => {
    await seedAdmin(settings);

    const second = await seedAdmin(settings);
    const third = await seedAdmin({ ...settings, name: 'Other Name', password: 'different1' });

    expect(second).toEqual({ status: 'exists', message: 'Admin already exists: ******1234' });
    expect(third.status).toBe('exists');
    expect(await prisma.user.count({ where: { phone: settings.phone } })).toBe(1);
    const user = await prisma.user.findUniqueOrThrow({ where: { phone: settings.phone } });
    expect(user.name).toBe('First Admin');
    expect((await login(settings.phone, settings.password)).status).toBe(200);
    expect((await login(settings.phone, 'different1')).status).toBe(401);
  });

  it('promotes an existing normal user and keeps the password and the name', async () => {
    const hash = await hashPassword('oldpass123');
    await createTestUser({ phone: settings.phone, name: 'Old Name', passwordHash: hash });

    const result = await seedAdmin(settings);

    expect(result).toEqual({
      status: 'promoted',
      message: 'Existing user promoted to admin: ******1234',
    });
    const user = await prisma.user.findUniqueOrThrow({ where: { phone: settings.phone } });
    expect(user).toMatchObject({ systemRole: 'ADMIN', name: 'Old Name', passwordHash: hash });
    expect((await login(settings.phone, 'oldpass123')).body.data.user.systemRole).toBe('ADMIN');
    expect((await login(settings.phone, settings.password)).status).toBe(401);
  });

  it('refuses a disabled user and changes nothing', async () => {
    await createTestUser({ phone: settings.phone, name: 'Disabled', isActive: false });

    await expect(seedAdmin(settings)).rejects.toThrow(SeedError);
    await expect(seedAdmin(settings)).rejects.toThrow(/disabled/);

    const user = await prisma.user.findUniqueOrThrow({ where: { phone: settings.phone } });
    expect(user).toMatchObject({ systemRole: 'USER', isActive: false, name: 'Disabled' });
  });

  it('never has the password in a result or an error message', async () => {
    const messages: string[] = [];
    messages.push((await seedAdmin(settings)).message);
    messages.push((await seedAdmin(settings)).message);
    await prisma.user.update({ where: { phone: settings.phone }, data: { isActive: false } });
    await seedAdmin(settings).catch((e: Error) => messages.push(e.message));

    for (const message of messages) expect(message).not.toContain(settings.password);
    expect(messages).toHaveLength(3);
  });
});

describe('parseAdminSettings', () => {
  const good = {
    ADMIN_PHONE: '9876501234',
    ADMIN_NAME: 'First Admin',
    ADMIN_PASSWORD: 'strongpass1',
  };

  it('accepts good settings and trims the phone and the name', () => {
    expect(
      parseAdminSettings({ ...good, ADMIN_PHONE: ' 9876501234 ', ADMIN_NAME: ' First Admin ' }),
    ).toEqual(settings);
  });

  it.each([
    ['phone missing', { ADMIN_PHONE: undefined }, 'ADMIN_PHONE is missing'],
    ['phone with +91', { ADMIN_PHONE: '+919876501234' }, 'ADMIN_PHONE must be 10 digits'],
    ['phone starting with 4', { ADMIN_PHONE: '4876501234' }, 'ADMIN_PHONE must be 10 digits'],
    ['phone too short', { ADMIN_PHONE: '98765' }, 'ADMIN_PHONE must be 10 digits'],
    ['name missing', { ADMIN_NAME: undefined }, 'ADMIN_NAME is missing'],
    ['name of 1 letter', { ADMIN_NAME: 'A' }, 'ADMIN_NAME must be 2 to 100'],
    ['password missing', { ADMIN_PASSWORD: undefined }, 'ADMIN_PASSWORD is missing'],
    ['password too short', { ADMIN_PASSWORD: 'abc1' }, 'ADMIN_PASSWORD is not strong enough'],
    ['password with no number', { ADMIN_PASSWORD: 'onlyletters' }, 'NO_NUMBER'],
    ['password with no letter', { ADMIN_PASSWORD: '123456789' }, 'NO_LETTER'],
  ])('refuses: %s', (_label, change, text) => {
    expect(() => parseAdminSettings({ ...good, ...change })).toThrow(text);
  });

  it('never prints the password, even a weak one', () => {
    try {
      parseAdminSettings({ ...good, ADMIN_PASSWORD: 'weakpw' });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(SeedError);
      expect((error as Error).message).not.toContain('weakpw');
    }
  });

  it('lists every problem at once', () => {
    expect(() => parseAdminSettings({})).toThrow(
      /ADMIN_PHONE is missing[\s\S]*ADMIN_NAME is missing[\s\S]*ADMIN_PASSWORD is missing/,
    );
  });

  it('creates nothing when the settings are bad (the check runs first)', async () => {
    expect(() => parseAdminSettings({ ...good, ADMIN_PHONE: '123' })).toThrow();
    expect(await prisma.user.count()).toBe(0);
  });
});
