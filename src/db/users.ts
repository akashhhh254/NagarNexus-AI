import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { notifications, users } from './schema.ts';

const OWNER_EMAIL = 'thakareakash599@gmail.com';

export async function getUserByUid(uid: string) {
  try {
    const rows = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        name: users.name,
        role: users.role,
        departmentId: users.departmentId,
        wardId: users.wardId,
      })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database user lookup failed:', error);
    throw new Error('Unable to load user profile.', { cause: error });
  }
}

export async function getOrCreateUser(uid: string, email: string, name?: string) {
  try {
    const existing = await getUserByUid(uid);
    if (existing) {
      const updated = await db
        .update(users)
        .set({
          email,
          name: name || existing.name,
          updatedAt: new Date(),
        })
        .where(eq(users.uid, uid))
        .returning({
          id: users.id,
          uid: users.uid,
          email: users.email,
          name: users.name,
          role: users.role,
          departmentId: users.departmentId,
          wardId: users.wardId,
        });
      return updated[0];
    }

    // First real signed-in user or app owner gets super_admin role
    const realCountRes = await db
      .select({ total: count() })
      .from(users)
      .where(eq(users.isDemoAccount, false));
    const isInitialOwner = email.toLowerCase() === OWNER_EMAIL || (realCountRes[0]?.total ?? 0) === 0;
    const assignedRole = isInitialOwner ? 'super_admin' : 'citizen';

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email,
        name: name || email.split('@')[0] || 'Civic User',
        role: assignedRole,
        isDemoAccount: false,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, updatedAt: new Date() },
      })
      .returning({
        id: users.id,
        uid: users.uid,
        email: users.email,
        name: users.name,
        role: users.role,
        departmentId: users.departmentId,
        wardId: users.wardId,
      });

    return inserted[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database user synchronization failed.', { cause: error });
  }
}

export async function getUnreadNotificationCount(userId: number): Promise<number> {
  try {
    const res = await db
      .select({ total: count() })
      .from(notifications)
      .where(eq(notifications.userId, userId));
    return res[0]?.total ?? 0;
  } catch {
    return 0;
  }
}
