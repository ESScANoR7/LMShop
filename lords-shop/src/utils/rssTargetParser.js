/**
 * Client-side mirror of backend/services/auto_rss_parser.py
 * Parses Lords Mobile RSS target lines live as the user types:
 *   [R4x]BulldogUA K:1098 X:206 Y:550
 *   R4x]BulldogUA K:1098 X:206 Y:550 (missing opening bracket)
 *   [R4x] BulldogUA k:1098 x:206 y:550
 */

const BANK_PREFIX_RE = /^\s*(?:банк|bank)\s*#?\s*\d+\s*[:\-–—]\s*/i;
const COORD_K_RE = /(?:^|[\s,;/|])K\s*[:=]?\s*(\d{1,5})(?=$|[\s,;/|])/i;
const COORD_X_RE = /(?:^|[\s,;/|])X\s*[:=]?\s*(\d{1,5})(?=$|[\s,;/|])/i;
const COORD_Y_RE = /(?:^|[\s,;/|])Y\s*[:=]?\s*(\d{1,5})(?=$|[\s,;/|])/i;
const PLAYER_ALLOWED_RE = /^[A-Za-z0-9 ]+$/;

export function parseRssTarget(rawInput) {
  const cleaned = String(rawInput || '')
    .replace(BANK_PREFIX_RE, '')
    .replace(/\t/g, ' ')
    .replace(/（/g, '[')
    .replace(/）/g, ']')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return { ok: false, errorCode: 'empty', data: null };
  }

  const mK = cleaned.match(COORD_K_RE);
  const mX = cleaned.match(COORD_X_RE);
  const mY = cleaned.match(COORD_Y_RE);

  const missingCoords = [];
  if (!mK) missingCoords.push('K');
  if (!mX) missingCoords.push('X');
  if (!mY) missingCoords.push('Y');

  if (missingCoords.length > 0) {
    return {
      ok: false,
      errorCode: 'missing_coords',
      missingCoords,
      data: null,
    };
  }

  const kingdom = parseInt(mK[1], 10);
  const x = parseInt(mX[1], 10);
  const y = parseInt(mY[1], 10);

  const firstIdx = Math.min(mK.index, mX.index, mY.index);
  let leftPart = cleaned.slice(0, firstIdx).replace(/^[\s,;/|-]+|[\s,;/|-]+$/g, '');

  if (!leftPart) {
    leftPart = cleaned
      .replace(COORD_K_RE, ' ')
      .replace(COORD_X_RE, ' ')
      .replace(COORD_Y_RE, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[\s,;/|-]+|[\s,;/|-]+$/g, '');
  }

  let guildTag = '';
  let player = '';
  const warnings = [];

  const mFull = leftPart.match(/^\[\s*([^\[\]]+?)\s*\]\s*(.+)$/);
  const mNoOpen = leftPart.match(/^([^\[\]\s]+)\s*\]\s*(.+)$/);
  const mNoClose = leftPart.match(/^\[\s*([^\[\]\s]+)\s+(.+)$/);

  if (mFull) {
    guildTag = mFull[1].trim();
    player = mFull[2].trim();
  } else if (mNoOpen) {
    guildTag = mNoOpen[1].trim();
    player = mNoOpen[2].trim();
    warnings.push('auto_fixed_open_bracket');
  } else if (mNoClose) {
    guildTag = mNoClose[1].trim();
    player = mNoClose[2].trim();
    warnings.push('auto_fixed_close_bracket');
  } else {
    return {
      ok: false,
      errorCode: 'missing_guild_tag',
      data: { kingdom, x, y },
    };
  }

  guildTag = guildTag.replace(/^[\[\]\s]+|[\[\]\s]+$/g, '');
  player = player.replace(/\s+/g, ' ').trim();

  const partial = { guildTag, player, kingdom, x, y };

  if (!guildTag) {
    return { ok: false, errorCode: 'empty_guild_tag', data: partial };
  }
  if (guildTag.length > 8) {
    return { ok: false, errorCode: 'guild_tag_too_long', data: partial };
  }
  if (!player) {
    return { ok: false, errorCode: 'empty_player', data: partial };
  }
  if (player.length > 20) {
    return { ok: false, errorCode: 'player_too_long', data: partial };
  }
  if (!PLAYER_ALLOWED_RE.test(player) || !/[A-Za-z0-9]/.test(player)) {
    return { ok: false, errorCode: 'player_invalid_chars', data: partial };
  }
  const letters = (player.match(/[A-Za-z]/g) || []).length;
  if (letters > 12) {
    return { ok: false, errorCode: 'player_too_many_letters', letterCount: letters, data: partial };
  }
  if (kingdom < 1 || kingdom > 1990) {
    return { ok: false, errorCode: 'invalid_kingdom', data: partial };
  }
  if (x < 0 || x > 511) {
    return { ok: false, errorCode: 'invalid_x', data: partial };
  }
  if (y < 0 || y > 1023) {
    return { ok: false, errorCode: 'invalid_y', data: partial };
  }

  return {
    ok: true,
    warnings,
    data: {
      guildTag,
      player,
      kingdom,
      x,
      y,
      formatted: `[${guildTag}]${player} K:${kingdom} X:${x} Y:${y}`,
    },
  };
}

export function getParserErrorText(result, t) {
  if (!result || result.ok) return '';
  switch (result.errorCode) {
    case 'empty':
      return t('orderModal.errEmpty', 'Введіть дані у форматі [Тег]Нік K:1098 X:206 Y:550');
    case 'missing_coords':
      return t('orderModal.errMissingCoords', {
        coords: (result.missingCoords || []).join(', '),
        defaultValue: `Не знайдено координати: ${(result.missingCoords || []).join(', ')}`,
      });
    case 'missing_guild_tag':
      return t('orderModal.errMissingGuild', 'Вкажіть тег гільдії та нік у форматі [Тег]Нікнейм');
    case 'empty_guild_tag':
      return t('orderModal.errEmptyGuild', 'Тег гільдії не може бути порожнім');
    case 'guild_tag_too_long':
      return t('orderModal.errGuildTooLong', 'Тег гільдії занадто довгий (максимум 8 символів)');
    case 'empty_player':
      return t('orderModal.errEmptyPlayer', 'Вкажіть нікнейм замку після тегу гільдії');
    case 'player_too_long':
      return t('orderModal.errPlayerTooLong', 'Нікнейм занадто довгий (максимум 20 символів)');
    case 'player_invalid_chars':
      return t('orderModal.errPlayerChars', 'Нікнейм має містити лише латинські літери, цифри та пробіли');
    case 'player_too_many_letters':
      return t('orderModal.errPlayerLetters', 'У нікнеймі забагато літер (максимум 12)');
    case 'invalid_kingdom':
      return t('orderModal.errKingdom', 'Королівство K має бути в діапазоні 1–1990');
    case 'invalid_x':
      return t('orderModal.errX', 'Координата X має бути в діапазоні 0–511');
    case 'invalid_y':
      return t('orderModal.errY', 'Координата Y має бути в діапазоні 0–1023');
    default:
      return t('orderModal.errGeneric', 'Перевірте формат координат');
  }
}
