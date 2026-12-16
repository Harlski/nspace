/**
 * Draw order around avatars, so effects wrap around the player instead of sitting behind
 * the identicon:
 *
 * 1. floor parts (aura floor sigils, trail decals) - beneath the player;
 * 2. identicon sprites (`Game.makeAvatar`);
 * 3. each avatar's depth-only occluder (`attachAvatarDepthOccluder`);
 * 4. volumetric effect parts (usables, aura orbits / rising motes / light columns) with depth
 *    test on - pixels in front of the player draw over the identicon, pixels behind it are
 *    hidden by it.
 */
export const AVATAR_DEPTH_OCCLUDER_RENDER_ORDER = 2.5;
export const AROUND_AVATAR_RENDER_ORDER = 2.6;
