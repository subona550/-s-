/**
 * Micro TasksPay • Telegram Mini App Core Engine (Fast, Smooth & Anti-Hang Build)
 */
'use strict';

const tg = window.Telegram?.WebApp;
const API_BASE = (typeof WORKER_API !== 'undefined' && WORKER_API) ? WORKER_API.replace(/\/+$/, '') : 'https://tg-task-api.yourname.workers.dev';
const CACHE_KEYS = {
  SETTINGS: 'mt_pro_settings_v2', TASKS: 'mt_pro_active_tasks_v2', MYSUBS: 'mt_pro_mysubs_v2',
  USER: 'mt_pro_user_v2', CURRENCY: 'mt_pro_currency_v2', LANG: 'mt_pro_lang_v2', AUTH_SESSION: 'mt_pro_auth_session_v2'
};
const TASKS_PAGE_SIZE = 15, TASKS_STALE_MS = 15000, CUSTOM_RULE_MARKER = '[নিজের নিয়ম]', PROOF_NOTE_MARKER = '[প্রুফ নির্দেশনা]';
const SPA_PAGE_MAP = { '': 'home', 'index.html': 'home', 'tasks.html': 'tasks', 'create.html': 'create', 'profile.html': 'profile' };

const DEFAULT_SETTINGS = {
  newsTicker: 'স্বাগতম! বট Start ভেরিফাই করে সোশাল মিডিয়া, ওয়েবসাইট ভিজিট এবং অ্যাড দেখে টাকা ও USDT আয় করুন।',
  minDeposit: 50, maxDeposit: 10000, minWithdraw: 100, maxWithdraw: 10000, withdrawFeePercent: 0,
  minTaskReward: 1, maxTaskReward: 500, referralCommission: 10, usdtRate: 120, usdtWallet: '',
  bkashNumber: '01700000000', nagadNumber: '01800000000', tonWallet: 'UQ_YOUR_TON_WALLET',
  supportUsername: '', channelUsername: '', requireBotStart: true,
  monetagZoneId: '', monetagSdkUrl: 'https://libtl.com/sdk.js', monetagRewardAmount: 0.5, monetagDailyLimit: 20, monetagCooldownSec: 30,
  adsgramRewardedBlockId: '', adsgramRewardAmount: 0.5, adsgramDailyLimit: 20, adsgramCooldownSec: 30,
  adsgramTaskBlockId: '', adsgramTaskReward: 1.0, adsgramDebug: false
};

const DEPOSIT_METHODS = ['bKash', 'Nagad', 'TON / USDT'];
const WITHDRAW_METHODS = ['bKash', 'Nagad', 'Mobile Recharge', 'TON / USDT'];
const RECHARGE_OPERATORS = ['Grameenphone', 'Robi', 'Airtel', 'Banglalink', 'Teletalk', 'Skitto'];

const $ = id => document.getElementById(id);
const readStorage = (k, fb = null) => { try { const v = localStorage.getItem(k); return v !== null ? v : fb; } catch { return fb; } };
const readJsonCache = (k, fb = null) => { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : fb; } catch { return fb; } };
const writeJsonCache = (k, d) => { try { localStorage.setItem(k, JSON.stringify(d)); } catch {} };

// ১. গ্লোবাল স্টেট
const AppState = {
  lang: readStorage(CACHE_KEYS.LANG, 'bn') === 'en' ? 'en' : 'bn',
  currency: readStorage(CACHE_KEYS.CURRENCY, 'BDT') === 'USDT' ? 'USDT' : 'BDT',
  user: null, isAdmin: false, authReady: false, listeningUid: null,
  settings: { ...DEFAULT_SETTINGS }, tasksMap: {}, activeTasks: [], mySubs: {},
  walletCache: { deps: [], wds: [], wdFilter: 'wd-all' },
  openedTasks: {},
  hasFetchedTasks: false, lastTasksFetchAt: 0, activeCompressions: 0,
  activeWalletView: null, activeTaskDetailId: null, adsgramController: null, adsgramInitKey: '',
  navToken: 0, isNavigating: false, pageHtmlCache: {}, sdkPromises: {}, inFlight: new Set(),
  loaderShownAt: 0, loaderHideTimer: null, loaderSafetyTimer: null,
  timers: { adCooldown: null, monetagCooldown: null, taskStay: null, toast: null },
  filters: { sort: 'newest', hideDone: true, limit: TASKS_PAGE_SIZE, mySubs: 'all', homeCatsExpanded: false }
};

// ২. ভাষা (I18N)
const I18N = {
  bn: {
    nav_home: 'হোম', nav_tasks: 'কাজ', nav_create: 'পোস্ট', nav_profile: 'উইথড্র',
    loader_badge: 'নিরাপদ মাইক্রো আর্নিং', loader_subtitle: 'সহজ কাজ ও তাৎক্ষণিক পেমেন্ট সিস্টেম',
    loader_status_init: 'সিস্টেম লোড হচ্ছে...', loader_status_auth: 'অ্যাকাউন্ট যাচাই হচ্ছে...', loader_status_ready: 'প্রস্তুত হচ্ছে...',
    currency_usdt: 'কারেন্সি: USDT ($) • রেট ৳{rate}/$', currency_bdt: 'কারেন্সি: টাকা (৳ BDT)',
    lang_switched: 'ভাষা: বাংলা চালু হয়েছে', copied: '{label} কপি হয়েছে!', copy_btn: 'কপি', close_btn: 'বন্ধ করুন',
    confirm_title: 'নিশ্চিত করুন', prompt_title: 'তথ্য দিন', prompt_placeholder: 'এখানে লিখুন...', invalid_link: 'এই লিংকটি সঠিক নয়!',
    tg_only_title: 'টেলিগ্রাম মিনি অ্যাপ', tg_only_desc: 'নিরাপত্তার জন্য এই অ্যাপটি শুধুমাত্র আমাদের অফিসিয়াল টেলিগ্রাম বটের ভেতর থেকে ব্যবহার করা যাবে।', tg_only_btn: 'বটে গিয়ে ওপেন করুন →',
    bot_need_start: 'কাজ করতে হলে আগে আমাদের টেলিগ্রাম বটে /start করুন!', bot_no_perm: 'অনুমতি দেওয়া হয়নি। নিচের "বটে গিয়ে /start করুন" বাটনে চাপ দিন।',
    bot_verified_ok: 'আপনার বট ভেরিফিকেশন সম্পন্ন হয়েছে!', bot_recheck_tip: 'এখন "বটে গিয়ে /start করুন" এ ট্যাপ করে /start দিয়ে রিচেক করুন।',
    bot_not_found: 'এখনো বট Start পাওয়া যায়নি। বটে গিয়ে /start দিয়ে আবার চেক করুন।', bot_username_missing: 'firebase-config.js ফাইলে আপনার বটের BOT_USERNAME সেট করুন!',
    bot_verified_badge: 'ভেরিফায়েড অ্যাকাউন্ট', bot_unverified_badge: 'বট Start বাকি (Verify)',
    admin_card_title: 'অ্যাডমিন কন্ট্রোল প্যানেল', admin_card_desc: 'ডিপোজিট, উইথড্র, রিপোর্ট, ইউজার ব্যালেন্স এবং অ্যাপ সেটিংস আলাদা ড্যাশবোর্ড থেকে নিয়ন্ত্রণ করুন।', admin_open_btn: 'অ্যাডমিন প্যানেল খুলুন →',
    ad_per: '/ অ্যাড', ad_today: 'আজ: {count}/{limit}', ad_left: 'বাকি: {rem}টি', ad_limit_end: 'আজকের লিমিট শেষ', ad_wait: 'অপেক্ষা করুন ({sec}s)',
    ad_loading: 'অ্যাড লোড হচ্ছে...', ad_verifying: 'বোনাস যাচাই হচ্ছে...', ad_won: 'অভিনন্দন! {amt} আপনার ব্যালেন্সে যোগ হয়েছে!',
    ad_none: 'অ্যাডটি সম্পূর্ণ দেখা হয়নি বা বর্তমানে অ্যাড নেই।', ad_wait_more: 'অনুগ্রহ করে আরও {sec} সেকেন্ড অপেক্ষা করুন।',
    monetag_title: 'Monetag Rewarded Ad', monetag_desc: 'স্পন্সরড অ্যাড দেখুন এবং সাথে সাথে বোনাস আয় করুন', monetag_btn: 'অ্যাড দেখুন • {amt}',
    monetag_no_zone: 'অ্যাডমিন প্যানেল থেকে Monetag Zone ID সেট করলে এটি চালু হবে।',
    adsgram_title: 'AdsGram Video Ad', adsgram_desc: 'ভিডিও অ্যাড দেখে তাৎক্ষণিক বোনাস আয় করুন', adsgram_btn: 'ভিডিও দেখুন • {amt}',
    adsgram_task_title: 'AdsGram Partner Task', adsgram_task_desc: 'নিচের স্পন্সরড টাস্কটি সম্পন্ন করে বোনাস ক্লেইম করুন:',
    adsgram_task_reward_lbl: 'বোনাস', adsgram_task_start: 'শুরু করুন', adsgram_task_claim: 'ক্লেইম', adsgram_task_done: 'সম্পন্ন ✓',
    adsgram_task_ok: 'Partner Task সম্পন্ন হয়েছে! যাচাইয়ের পর বোনাস যোগ হবে।', adsgram_no_banner: 'এই মুহূর্তে কোনো স্পন্সরড টাস্ক নেই, পরে চেষ্টা করুন।',
    adsgram_no_sdk: 'AdsGram SDK লোড হয়নি, অ্যাড ব্লকার বন্ধ করে চেষ্টা করুন।', adsgram_debug_tip: 'Debug মোডে রিওয়ার্ড কল হয় না—লাইভ মোডে অটো বোনাস যোগ হবে।',
    adsgram_queued: 'অ্যাড দেখা হয়েছে! কিছুক্ষণের মধ্যে বোনাস যোগ হবে।',
    all_items: 'সব কাজ', cat_more: 'আরও {n}টি ক্যাটাগরি', cat_less: 'কম ক্যাটাগরি দেখান', cat_ads: 'Ads বোনাস', cat_all: 'সবগুলো',
    sort_newest: 'নতুন কাজ আগে', sort_highest: 'বেশি রেট আগে', sort_ending: 'দ্রুত শেষ হবে', hide_done_on: 'শুধু নতুন কাজ', hide_done_off: 'সব দেখাচ্ছে',
    home_ads_title: 'Ads দেখে ইনস্ট্যান্ট আয়', home_ads_desc: 'প্রতি অ্যাডে সর্বোচ্চ <b class="pro-highlight">{amt}</b> তাৎক্ষণিক বোনাস', home_ads_btn: 'আয় শুরু →',
    home_no_tasks: 'আপাতত কোনো চলমান কাজ নেই।', home_all_done: 'দারুণ! আপনার করার মতো সব সাম্প্রতিক কাজ সম্পন্ন হয়েছে।', home_see_all: 'সব কাজ ও অ্যাড দেখুন →',
    refer_title: 'সদস্য রেফার করুন', refer_desc: 'আপনার লিংকে কেউ জয়েন করে কাজ করলে আজীবন <b id="commission-text">{rate}%</b> কমিশন পাবেন।',
    support_channel: 'অফিসিয়াল চ্যানেল', support_admin: 'সাপোর্ট টিম',
    task_not_found: 'কাজটি আর পাওয়া যাচ্ছে না!', task_detail_title: 'কাজের বিস্তারিত', task_yours: 'আপনার কাজ', task_do_cta: 'কাজ করুন',
    task_review: 'রিভিউতে', task_done: 'সম্পন্ন', task_redo: 'পুনরায় দিন', task_left_short: '{n} বাকি',
    task_open_btn: 'কাজ / লিংক ওপেন করুন ({amt})', task_mine_disabled: 'এটি আপনার নিজের দেওয়া কাজ',
    task_pending_disabled: 'আপনার প্রুফ রিভিউতে আছে', task_approved_disabled: 'অনুমোদিত ({amt} পেয়েছেন)',
    task_rejected_msg: 'আগের প্রুফ বাতিল হয়েছে{reason}। নিয়ম মেনে পুনরায় প্রুফ দিন:', task_reopen_btn: 'পুনরায় কাজ ও প্রুফ দিন',
    task_earn: 'পেমেন্ট: {amt}', task_sec: '~{sec} সেকেন্ড', task_img_req: '{n}টি স্ক্রিনশট',
    task_completed_of: 'সম্পন্ন: <b>{a}/{q}</b>', task_remaining_of: 'বাকি: <b>{r}</b> জন',
    step1_title: '১. কাজের নিয়মাবলি', rule_custom: 'ক্রেতার নিয়ম', rule_preset: 'নির্ধারিত নিয়ম',
    step2_title: '২. প্রুফ নির্দেশনা', proof_note_default: 'নির্দেশনা অনুযায়ী প্রুফ জমা দিন।',
    proof_req_tag: 'মোট প্রুফ: {mp}টি (কমপক্ষে {mi}টি আসল স্ক্রিনশট বাধ্যতামূলক)',
    sec_notice: 'সিকিউর যাচাই: লিংক ওপেন করে কমপক্ষে <b>{sec} সেকেন্ড</b> কাজ সম্পন্ন করুন। পুরোনো বা ভুয়া স্ক্রিনশট দিলে সিস্টেম ব্লক করবে।',
    step3_title: '৩. কাজ শুরু ও প্রুফ জমা',
    tasks_none_cat: 'এই ক্যাটাগরিতে কোনো চলমান কাজ নেই।', tasks_hidden_all: 'এই মুহূর্তে নতুন কাজ নেই (বাকি {n}টি কাজ সম্পন্ন বা রিভিউতে আছে)।',
    tasks_show_all_btn: 'সব কাজ দেখান', load_more_tasks: 'আরও কাজ দেখুন ({n}টি বাকি)',
    sub_all: 'সব ({n})', sub_pending: 'রিভিউ ({n})', sub_approved: 'সম্পন্ন ({n})', sub_rejected: 'বাতিল ({n})',
    sub_none: 'আপনি এখনো কোনো কাজের প্রুফ জমা দেননি।', sub_none_filter: 'এই ফিল্টারে কোনো কাজের তথ্য নেই।', sub_reason: 'কারণ: {r}',
    stay_wait_btn: 'যাচাই চলছে... ({sec}s)', stay_wait_note: 'নিরাপত্তার জন্য কাজটি সম্পূর্ণ করতে আরও {sec} সেকেন্ড অপেক্ষা করুন।',
    stay_ready_btn: 'সব প্রুফ সাবমিট করুন', stay_ready_note: 'সময় যাচাই সম্পন্ন! এখন আসল প্রুফ জমা দিতে পারেন।',
    proof_header_hint: 'কমপক্ষে {mp}টি প্রুফ ({mi}টি স্ক্রিনশট বাধ্যতামূলক)', reopen_link_btn: 'লিংক খুলুন', add_proof_btn: 'আরও প্রুফ যোগ করুন',
    pledge_text: 'আমি নিয়ম মেনে কাজটি সঠিকভাবে করেছি। ভুয়া বা পুরোনো স্ক্রিনশট দিলে পেমেন্ট বাতিল ও অ্যাকাউন্ট ব্লক হতে পারে।',
    proof_slot_title: 'প্রুফ #{idx}', proof_req_img: 'স্ক্রিনশট বাধ্যতামূলক', proof_opt_img: 'ছবি বা টেক্সট', proof_remove: 'মুছুন',
    proof_text_ph: 'প্রুফ তথ্য / @username / ভিজিট কোড লিখুন...',
    proof_dup_global: 'এই স্ক্রিনশটটি আগে অন্য কাজে ব্যবহার করা হয়েছে! নতুন কাজের আসল স্ক্রিনশট দিন।',
    proof_processing: 'ছবি প্রসেস হচ্ছে, ২ সেকেন্ড অপেক্ষা করে আবার চাপুন...', proof_pledge_req: 'প্রুফ জমা দেওয়ার আগে সিকিউরিটি চেকবক্সে টিক দিন।',
    proof_dup_slot: 'একই স্ক্রিনশট দুইবার দেওয়া যাবে না! প্রতিটি স্লটে ভিন্ন প্রমাণ দিন।',
    proof_spam: 'ভুয়া বা অসম্পূর্ণ তথ্য ("{txt}") গ্রহণযোগ্য নয়! সঠিক তথ্য লিখুন।', proof_dup_text: 'একই টেক্সট বারবার লিখে প্রুফ দেওয়া যাবে না!',
    proof_need_imgs: 'কমপক্ষে {mi}টি আসল স্ক্রিনশট আপলোড করা বাধ্যতামূলক!', proof_need_total: 'মোট কমপক্ষে {mp}টি সঠিক প্রুফ পূরণ করতে হবে!',
    proof_submitting: 'সিকিউরিটি যাচাই ও জমা হচ্ছে...', proof_submitted: 'আপনার প্রুফ সফলভাবে জমা হয়েছে! অনুমোদনের পর পেমেন্ট পাবেন।',
    report_prompt: 'এই কাজটিতে কী সমস্যা (যেমন: ভুয়া লিংক, কাজ করছে না, প্রতারণা) তা লিখুন:', report_title: 'কাজ রিপোর্ট করুন', report_ph: 'সমস্যার বিবরণ লিখুন...',
    report_min: 'কমপক্ষে ৪ অক্ষরের কারণ লিখুন।', report_sent: 'রিপোর্ট পাঠানো হয়েছে! অ্যাডমিন যাচাই করে ব্যবস্থা নেবে।',
    create_tab_new: 'নতুন কাজ দিন', create_tab_mine: 'আমার কাজ ও রিভিউ',
    rule_mode_label: 'কাজের নিয়মাবলি নির্ধারণ করুন', rule_preset_btn: 'নির্ধারিত নিয়ম', rule_custom_btn: 'নিজের নিয়ম লিখুন',
    rule_custom_ph: 'কাজটি কীভাবে করতে হবে তা ধাপে ধাপে নিজের ভাষায় লিখুন...', rule_copy_preset: 'ডিফল্ট নিয়ম এনে এডিট করুন',
    rule_default_prefix: 'এই কাজের ডিফল্ট নিয়ম:', rule_copied_toast: 'ডিফল্ট নিয়ম বসানো হয়েছে, এখন আপনার মতো এডিট করুন।',
    reward_range_hint: '(সর্বনিম্ন {min} - সর্বোচ্চ {max})',
    create_err_title: 'কাজের টাইটেল কমপক্ষে ৬ অক্ষরের মধ্যে স্পষ্টভাবে লিখুন!', create_err_rule: 'নিজস্ব কাজের নিয়ম কমপক্ষে ১০ অক্ষরের মধ্যে স্পষ্ট করে লিখুন!',
    create_err_reward: 'প্রতি কাজের রেট {min} থেকে {max}-এর মধ্যে হতে হবে', create_err_qty: 'কতজন কাজ করবে তা কমপক্ষে ১ হতে হবে',
    create_err_bal: 'আপনার ব্যালেন্স পর্যাপ্ত নয়! আগে টাকা বা USDT ডিপোজিট করুন।', create_err_url: 'সঠিক ওয়েবসাইট বা ডিরেক্ট লিংক দিন (যেমন: https://example.com)',
    create_submitting: 'পাবলিশ হচ্ছে...', create_submit_btn: 'কাজ পাবলিশ করুন', create_success: 'আপনার কাজটি সফলভাবে পাবলিশ হয়েছে!',
    my_tasks_empty: 'আপনি এখনো কোনো কাজ পোস্ট করেননি।',
    status_approved: 'সম্পন্ন', status_paid: 'পেইড', status_rejected: 'বাতিল', status_paused: 'পজড', status_active: 'চালু', status_pending: 'পেন্ডিং',
    btn_approve: 'অনুমোদন দিন', btn_reject: 'বাতিল করুন', btn_pause: 'পজ করুন', btn_resume: 'চালু করুন', btn_done_badge: 'সম্পন্ন', btn_delete_refund: 'বাতিল ও রিফান্ড',
    chip_approved: 'অনুমোদিত: {n}', chip_rejected: 'বাতিল: {n}', chip_pending: 'পেন্ডিং: {n}',
    pause_updating: 'পরিবর্তন হচ্ছে...', pause_msg: 'কাজটি সাময়িকভাবে পজ করা হয়েছে।', resume_msg: 'কাজটি আবার চালু করা হয়েছে!',
    approve_ok: 'প্রুফ অনুমোদিত হয়েছে ও পেমেন্ট সম্পন্ন!', reject_prompt: 'কেন প্রুফটি বাতিল করা হচ্ছে তা লিখুন (ওয়ার্কার দেখতে পাবেন):',
    reject_title: 'প্রুফ বাতিলের কারণ', reject_ph: 'যেমন: ভুল স্ক্রিনশট দিয়েছেন / জয়েন করেননি', reject_default: 'সঠিক প্রুফ দেওয়া হয়নি', reject_ok: 'প্রুফটি বাতিল করা হয়েছে।',
    delete_confirm: 'আপনি কি নিশ্চিতভাবে এই কাজটি বাতিল করতে চান? বাকি স্লটের টাকা রিফান্ড হবে।', delete_title: 'কাজ বাতিল', delete_ok: 'কাজ বাতিল হয়েছে! রিফান্ড: {amt}',
    profile_sub: 'ID: {id} • মোট রেফার: {ref} জন', usdt_eq_lbl: '≈ {usdt} ($1 = ৳{rate})', usdt_calc_title: 'USDT কনভার্টার',
    usdt_input_ph: 'USDT লিখুন (যেমন 1)', usdt_dep_preview: 'মোট: {bdt} ≈ ${usdt} USDT', usdt_dep_empty: 'টাকা অথবা USDT-র পরিমাণ লিখুন',
    usdt_wd_preview: 'আপনি পাবেন: {bdt} ≈ ${usdt} USDT', usdt_wd_empty: 'উত্তোলনের পরিমাণ লিখুন', usdt_net_label: 'USDT / Crypto নেটওয়ার্ক',
    wd_recharge_op_lbl: 'সিম অপারেটর (Mobile Recharge)',
    dep_send_selected: 'নিচের {method} নম্বরে Send Money করুন:', dep_send_crypto: 'নিচের {method} ওয়ালেটে ট্রান্সফার করুন ($1 = ৳{rate}):',
    dep_send_tip_mobile: 'উপরের নম্বরটি কপি করে Send Money করুন, তারপর নিচে আপনার নম্বর ও TrxID দিন।',
    dep_send_tip_crypto: 'উপরের ওয়ালেট/আইডিতে পাঠিয়ে নিচে আপনার ওয়ালেট/আইডি ও Hash/TrxID দিন।',
    dep_sender_lbl_mobile: 'যে {method} নম্বর থেকে পাঠিয়েছেন', dep_sender_lbl_crypto: 'যে ওয়ালেট / Binance ID থেকে পাঠিয়েছেন',
    wd_account_lbl_mobile: 'আপনার {method} নম্বর', wd_account_lbl_recharge: 'রিচার্জ করার মোবাইল নম্বর', wd_account_lbl_crypto: 'আপনার {net} ওয়ালেট / Address',
    wd_method_hint_mobile: 'আপনার সঠিক {method} পার্সোনাল নম্বর দিন (১১ ডিজিট)।',
    wd_method_hint_recharge: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন ও সিম অপারেটর ({op}) নির্বাচন করুন।',
    wd_method_hint_crypto: 'সঠিক {net} ওয়ালেট বা Binance Pay ID দিন ($1 = ৳{rate})।',
    wd_err_mobile_num: 'সঠিক ১১ ডিজিটের {method} নম্বর দিন!',
    wd_err_recharge_num: 'রিচার্জের জন্য সঠিক ১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর দিন (01XXXXXXXXX)!',
    dep_limit: 'লিমিট: সর্বনিম্ন {min} - সর্বোচ্চ {max}', wd_limit: 'লিমিট: সর্বনিম্ন {min} - সর্বোচ্চ {max}{fee}',
    wd_fee_yes: ' • চার্জ: {fee}%', wd_fee_no: ' • কোনো চার্জ নেই', wd_fee_preview: 'ফি ({pct}%): {fee} • পাবেন: {net}',
    dep_success: 'ডিপোজিট রিকোয়েস্ট পাঠানো হয়েছে! যাচাইয়ের পর ব্যালেন্স যোগ হবে।', wd_success: 'উইথড্র রিকোয়েস্ট সফলভাবে পাঠানো হয়েছে!',
    no_deposits: 'কোনো ডিপোজিট ইতিহাস নেই।', no_withdraws: 'এখনো কোনো উত্তোলন করা হয়নি।', no_history: 'কোনো পেমেন্ট প্রুফ নেই।',
    wd_stats_completed: 'কমপ্লিট উত্তোলন: {n}টি', wd_stats_pending: 'পেন্ডিং উত্তোলন: {n}টি', wd_stats_rejected: 'বাতিল: {n}টি',
    tx_section_title: 'পেমেন্ট প্রুফ',
    tx_filter_all: 'সব উত্তোলন ({n})', tx_filter_wd_done: 'পেইড / কমপ্লিট ({n})', tx_filter_wd_pending: 'পেন্ডিং ({n})',
    wd_proof_label: 'পেমেন্ট প্রুফ:', wd_proof_method_lbl: 'মেথড:', wd_proof_amt_lbl: 'পরিমাণ:',
    no_wd_completed_filter: 'এখনো কোনো উত্তোলন কমপ্লিট হয়নি।', no_wd_pending_filter: 'বর্তমানে কোনো উত্তোলন পেন্ডিং নেই।',
    tab_withdraw: 'টাকা উত্তোলন', tab_deposit: 'ডিপোজিট',
    net_error: 'ইন্টারনেট বা সার্ভারে সংযোগ পেতে সমস্যা হচ্ছে।', retry_btn: 'আবার চেষ্টা করুন', connecting: 'সংযোগ হচ্ছে...'
  },
  en: {
    nav_home: 'Home', nav_tasks: 'Tasks', nav_create: 'Post', nav_profile: 'Withdraw',
    loader_badge: 'SECURE MICRO EARNING', loader_subtitle: 'Smart Tasks & Instant Payouts',
    loader_status_init: 'Loading workspace...', loader_status_auth: 'Verifying account...', loader_status_ready: 'Almost ready...',
    currency_usdt: 'Currency: USDT ($) • Rate ৳{rate}/$', currency_bdt: 'Currency: BDT (৳)',
    lang_switched: 'Language: English enabled', copied: '{label} copied!', copy_btn: 'Copy', close_btn: 'Close',
    confirm_title: 'Confirm Action', prompt_title: 'Enter Details', prompt_placeholder: 'Type here...', invalid_link: 'Invalid URL link!',
    tg_only_title: 'Telegram Mini App', tg_only_desc: 'For security, this app can only be opened inside our official Telegram Bot.', tg_only_btn: 'Open in Bot →',
    bot_need_start: 'Please /start our Telegram bot before working!', bot_no_perm: 'Permission denied. Tap "Open Bot & /start" below.',
    bot_verified_ok: 'Your bot verification is complete!', bot_recheck_tip: 'Tap "Open Bot & /start", send /start and recheck.',
    bot_not_found: 'Bot start not detected yet. Send /start in bot and check again.', bot_username_missing: 'Please set BOT_USERNAME in firebase-config.js!',
    bot_verified_badge: 'Verified Account', bot_unverified_badge: 'Bot Start Required',
    admin_card_title: 'Admin Control Panel', admin_card_desc: 'Manage deposits, withdrawals, reports, user balances and app settings from a dedicated dashboard.', admin_open_btn: 'Open Admin Panel →',
    ad_per: '/ Ad', ad_today: 'Today: {count}/{limit}', ad_left: 'Left: {rem}', ad_limit_end: 'Daily limit reached', ad_wait: 'Please wait ({sec}s)',
    ad_loading: 'Loading ad...', ad_verifying: 'Verifying reward...', ad_won: 'Congrats! {amt} added to your balance!',
    ad_none: 'Ad was skipped or unavailable right now.', ad_wait_more: 'Please wait {sec} more seconds.',
    monetag_title: 'Monetag Rewarded Ad', monetag_desc: 'Watch sponsored ads and earn instant bonus rewards', monetag_btn: 'Watch Ad • {amt}',
    monetag_no_zone: 'Set Monetag Zone ID from Admin Panel to activate.',
    adsgram_title: 'AdsGram Video Ad', adsgram_desc: 'Watch video ads to earn instant rewards', adsgram_btn: 'Watch Video • {amt}',
    adsgram_task_title: 'AdsGram Partner Task', adsgram_task_desc: 'Complete the sponsored task below to claim:',
    adsgram_task_reward_lbl: 'Bonus', adsgram_task_start: 'Start', adsgram_task_claim: 'Claim', adsgram_task_done: 'Done ✓',
    adsgram_task_ok: 'Partner Task completed! Reward will be credited after check.', adsgram_no_banner: 'No sponsored task available right now, try later.',
    adsgram_no_sdk: 'AdsGram SDK failed to load, disable adblocker and retry.', adsgram_debug_tip: 'Debug mode does not trigger reward callback—switch to live mode.',
    adsgram_queued: 'Ad watched! Reward will be credited shortly.',
    all_items: 'All Tasks', cat_more: 'Show {n} more categories', cat_less: 'Show fewer categories', cat_ads: 'Ads Bonus', cat_all: 'View All',
    sort_newest: 'Newest First', sort_highest: 'Highest Pay', sort_ending: 'Ending Soon', hide_done_on: 'New Tasks Only', hide_done_off: 'Showing All',
    home_ads_title: 'Instant Ads Bonus', home_ads_desc: 'Earn up to <b class="pro-highlight">{amt}</b> per ad instantly', home_ads_btn: 'Earn Now →',
    home_no_tasks: 'No active tasks right now.', home_all_done: 'Great! You have completed all available recent tasks.', home_see_all: 'Browse All Tasks & Ads →',
    refer_title: 'Refer Friends', refer_desc: 'Earn <b id="commission-text">{rate}%</b> lifetime commission when friends join & complete tasks.',
    support_channel: 'Official Channel', support_admin: 'Support Team',
    task_not_found: 'Task is no longer available!', task_detail_title: 'Task Details', task_yours: 'Your Task', task_do_cta: 'Start Task',
    task_review: 'In Review', task_done: 'Completed', task_redo: 'Retry', task_left_short: '{n} left',
    task_open_btn: 'Open Task / Link ({amt})', task_mine_disabled: 'This is your own created task',
    task_pending_disabled: 'Your proof is under review', task_approved_disabled: 'Approved (Earned {amt})',
    task_rejected_msg: 'Previous proof rejected{reason}. Follow rules and resubmit:', task_reopen_btn: 'Redo Task & Submit Proof',
    task_earn: 'Pay: {amt}', task_sec: '~{sec}s', task_img_req: '{n} screenshot(s)',
    task_completed_of: 'Done: <b>{a}/{q}</b>', task_remaining_of: 'Left: <b>{r}</b>',
    step1_title: '1. Task Rules', rule_custom: 'Buyer Rules', rule_preset: 'Standard Rules',
    step2_title: '2. Proof Instructions', proof_note_default: 'Submit proof as instructed.',
    proof_req_tag: 'Min proofs: {mp} (At least {mi} real screenshot required)',
    sec_notice: 'Secure Check: Open link and stay at least <b>{sec} seconds</b>. Fake or reused screenshots will be blocked.',
    step3_title: '3. Start & Submit Proof',
    tasks_none_cat: 'No active tasks in this category.', tasks_hidden_all: 'No new tasks left right now ({n} task(s) done or in review).',
    tasks_show_all_btn: 'Show All Tasks', load_more_tasks: 'Load More ({n} left)',
    sub_all: 'All ({n})', sub_pending: 'Review ({n})', sub_approved: 'Done ({n})', sub_rejected: 'Rejected ({n})',
    sub_none: 'You have not submitted any task proof yet.', sub_none_filter: 'No submissions match this filter.', sub_reason: 'Reason: {r}',
    stay_wait_btn: 'Verifying... ({sec}s)', stay_wait_note: 'Please wait {sec} more seconds to complete verification.',
    stay_ready_btn: 'Submit All Proofs', stay_ready_note: 'Verification ready! Upload your real proofs now.',
    proof_header_hint: 'Minimum {mp} proofs ({mi} real screenshot required)', reopen_link_btn: 'Open Link', add_proof_btn: 'Add Another Proof',
    pledge_text: 'I completed this task honestly. Submitting fake or old screenshots may result in rejection or account ban.',
    proof_slot_title: 'Proof #{idx}', proof_req_img: 'Screenshot Required', proof_opt_img: 'Image or Text', proof_remove: 'Remove',
    proof_text_ph: 'Enter proof text / @username / code...',
    proof_dup_global: 'This screenshot was already used! Upload a fresh screenshot.',
    proof_processing: 'Processing image, wait 2 seconds and retry...', proof_pledge_req: 'Please check the security confirmation box before submitting.',
    proof_dup_slot: 'Duplicate screenshot in slots! Upload different proofs.',
    proof_spam: 'Spam/invalid text ("{txt}") is not allowed! Enter valid details.', proof_dup_text: 'Same text cannot be submitted multiple times!',
    proof_need_imgs: 'At least {mi} real screenshot(s) required!', proof_need_total: 'At least {mp} valid proof slots must be filled!',
    proof_submitting: 'Verifying & submitting...', proof_submitted: 'Proof submitted! You will be paid once approved.',
    report_prompt: 'Briefly describe the issue (e.g. broken link, scam, invalid):', report_title: 'Report Task', report_ph: 'Describe the issue...',
    report_min: 'Enter at least 4 characters.', report_sent: 'Report sent! Admin will review it shortly.',
    create_tab_new: 'Post New Task', create_tab_mine: 'My Tasks & Reviews',
    rule_mode_label: 'Select Task Rules Mode', rule_preset_btn: 'Standard Rules', rule_custom_btn: 'Write Custom Rules',
    rule_custom_ph: 'Write clear step-by-step instructions for workers...', rule_copy_preset: 'Copy Default Rules to Edit',
    rule_default_prefix: 'Default Rules for this Task:', rule_copied_toast: 'Default rules copied, edit as needed.',
    reward_range_hint: '(Min {min} - Max {max})',
    create_err_title: 'Task title must be at least 6 characters!', create_err_rule: 'Custom rules must be at least 10 characters!',
    create_err_reward: 'Reward must be between {min} and {max}', create_err_qty: 'Quantity must be at least 1',
    create_err_bal: 'Insufficient balance! Please deposit first.', create_err_url: 'Enter a valid URL (e.g. https://example.com)',
    create_submitting: 'Publishing...', create_submit_btn: 'Publish Task', create_success: 'Your task is now live!',
    my_tasks_empty: 'You have not posted any tasks yet.',
    status_approved: 'Completed', status_paid: 'Paid', status_rejected: 'Rejected', status_paused: 'Paused', status_active: 'Active', status_pending: 'Pending',
    btn_approve: 'Approve', btn_reject: 'Reject', btn_pause: 'Pause', btn_resume: 'Resume', btn_done_badge: 'Completed', btn_delete_refund: 'Cancel & Refund',
    chip_approved: 'Approved: {n}', chip_rejected: 'Rejected: {n}', chip_pending: 'Pending: {n}',
    pause_updating: 'Updating...', pause_msg: 'Task paused.', resume_msg: 'Task resumed!',
    approve_ok: 'Proof approved & worker paid!', reject_prompt: 'Enter reason for rejection (worker will see this):',
    reject_title: 'Rejection Reason', reject_ph: 'e.g. Wrong screenshot / Did not join', reject_default: 'Invalid proof submitted', reject_ok: 'Proof rejected.',
    delete_confirm: 'Cancel this task? Remaining slot funds will be refunded.', delete_title: 'Cancel Task', delete_ok: 'Task cancelled! Refunded: {amt}',
    profile_sub: 'ID: {id} • Referrals: {ref}', usdt_eq_lbl: '≈ {usdt} ($1 = ৳{rate})', usdt_calc_title: 'USDT Converter',
    usdt_input_ph: 'Enter USDT (e.g. 1)', usdt_dep_preview: 'Total: {bdt} ≈ ${usdt} USDT', usdt_dep_empty: 'Enter BDT or USDT amount',
    usdt_wd_preview: 'You receive: {bdt} ≈ ${usdt} USDT', usdt_wd_empty: 'Enter withdraw amount', usdt_net_label: 'USDT / Crypto Network',
    wd_recharge_op_lbl: 'SIM Operator (Mobile Recharge)',
    dep_send_selected: 'Send Money to the {method} number below:', dep_send_crypto: 'Transfer to the {method} wallet below ($1 = ৳{rate}):',
    dep_send_tip_mobile: 'Copy the number above, send money, then enter your sender number & TrxID below.',
    dep_send_tip_crypto: 'Send to the wallet/ID above, then enter your sender wallet/ID & Hash below.',
    dep_sender_lbl_mobile: 'Your Sender {method} Number', dep_sender_lbl_crypto: 'Your Sender Wallet / Binance ID',
    wd_account_lbl_mobile: 'Your {method} Number', wd_account_lbl_recharge: 'Mobile Number to Recharge', wd_account_lbl_crypto: 'Your {net} Wallet / Address',
    wd_method_hint_mobile: 'Enter a valid {method} personal number (11 digits).',
    wd_method_hint_recharge: 'Enter a valid 11-digit mobile number and select SIM operator ({op}).',
    wd_method_hint_crypto: 'Enter a valid {net} wallet or Binance Pay ID ($1 = ৳{rate}).',
    wd_err_mobile_num: 'Enter a valid 11-digit {method} number!',
    wd_err_recharge_num: 'Enter a valid 11-digit BD mobile number for recharge (01XXXXXXXXX)!',
    dep_limit: 'Limit: Min {min} - Max {max}', wd_limit: 'Limit: Min {min} - Max {max}{fee}',
    wd_fee_yes: ' • Fee: {fee}%', wd_fee_no: ' • Zero Fee', wd_fee_preview: 'Fee ({pct}%): {fee} • Receive: {net}',
    dep_success: 'Deposit request sent! Admin will verify shortly.', wd_success: 'Withdraw request submitted successfully!',
    no_deposits: 'No deposit history.', no_withdraws: 'No withdrawals yet.', no_history: 'No payment proofs yet.',
    wd_stats_completed: 'Completed: {n}', wd_stats_pending: 'Pending: {n}', wd_stats_rejected: 'Rejected: {n}',
    tx_section_title: 'Payment Proof',
    tx_filter_all: 'All ({n})', tx_filter_wd_done: 'Paid ({n})', tx_filter_wd_pending: 'Pending ({n})',
    wd_proof_label: 'Payment Proof:', wd_proof_method_lbl: 'Method:', wd_proof_amt_lbl: 'Amount:',
    no_wd_completed_filter: 'No completed withdrawals yet.', no_wd_pending_filter: 'No pending withdrawals right now.',
    tab_withdraw: 'Withdraw', tab_deposit: 'Deposit',
    net_error: 'Network or server connection error.', retry_btn: 'Try Again', connecting: 'Connecting...'
  }
};

function t(key, vars = {}) {
  let str = (I18N[AppState.lang] || I18N.bn)[key] ?? I18N.bn[key] ?? key;
  for (const [k, v] of Object.entries(vars)) str = str.replaceAll(`{${k}}`, v);
  return str;
}

const STATIC_TEXT_PAIRS = [
  ['আয়ের ক্যাটাগরি', 'Earning Categories'], ['সাম্প্রতিক কাজসমূহ', 'Recent Tasks'], ['সব দেখুন →', 'View All →'],
  ['চলমান কাজ', 'Available Tasks'], ['আমার জমা দেওয়া কাজ', 'My Submissions'], ['নতুন কাজ পোস্ট করুন', 'Post New Task'],
  ['আমার দেওয়া কাজগুলো', 'My Posted Tasks'], ['সদস্য রেফার করুন', 'Refer Friends'],
  ['লেনদেনের ইতিহাস', 'Payment Proof'], ['পেমেন্ট প্রুফ ও ট্রানজেকশন', 'Payment Proof'], ['পেমেন্ট প্রুফ', 'Payment Proof'],
  ['ডিপোজিট করুন', 'Deposit Balance'], ['টাকা উত্তোলন', 'Withdraw'], ['ডিপোজিট', 'Deposit'], ['উইথড্র', 'Withdraw'],
  ['ডিপোজিট ইতিহাস', 'Deposit History'], ['উইথড্র ইতিহাস', 'Withdraw History'], ['ডিপোজিট রিকোয়েস্ট পাঠান', 'Submit Deposit Request'],
  ['উইথড্র রিকোয়েস্ট পাঠান', 'Submit Withdraw Request'], ['বর্তমান ব্যালেন্স', 'Current Balance'], ['সর্বমোট কাজ সম্পন্ন', 'Tasks Done'],
  ['আমার দেওয়া কাজ', 'My Tasks'], ['রেফার কমিশন আয়', 'Referral Income'], ['সাপোর্ট ও চ্যানেল', 'Support & Channel'], ['নোটিশ', 'Notice']
];

function applyStaticTranslations(force = false) {
  const isEn = AppState.lang === 'en';
  document.documentElement.lang = isEn ? 'en' : 'bn';
  const searchInp = $('task-search-input');
  if (searchInp) searchInp.placeholder = isEn ? 'Search tasks by title or platform...' : 'কাজ বা প্ল্যাটফর্মের নাম দিয়ে খুঁজুন...';
  if (!isEn && !force) return;

  document.querySelectorAll('[data-i18n]').forEach(el => {
    const k = el.getAttribute('data-i18n');
    if (k) el.textContent = t(k);
  });
  const [fromIdx, toIdx] = isEn ? [0, 1] : [1, 0];
  document.querySelectorAll('.section-title, .section-title > span, .animated-gradient-text, .tab-btn, .btn, .stat-label, .hero-label, label, .ticker-badge, h1, h2, h3').forEach(el => {
    if (el.hasAttribute('data-i18n') || el.children.length > 0) return;
    const pair = STATIC_TEXT_PAIRS.find(p => p[fromIdx] === el.textContent.trim());
    if (pair) el.textContent = pair[toIdx];
  });
}

window.toggleAppLanguage = function() {
  haptic('light');
  AppState.lang = AppState.lang === 'bn' ? 'en' : 'bn';
  try { localStorage.setItem(CACHE_KEYS.LANG, AppState.lang); } catch {}
  syncLangToggleUI(); renderBottomNav(); applyStaticTranslations(true);
  updateBotVerifyBannerUI(); updateBalanceUI(); refreshActivePageUI();
  showToast(t('lang_switched'));
};

function syncLangToggleUI() {
  document.querySelectorAll('.js-lang-toggle').forEach(b => { b.textContent = AppState.lang === 'bn' ? 'EN' : 'বাং'; });
}

// ৩. প্ল্যাটফর্ম ও পেমেন্টের অর্জিনাল SVG লোগো
const PLATFORM_CONFIG = {
  website:   { name: 'Website / Link', color: '#059669', bg: '#ecfdf5', staySec: 15 },
  telegram:  { name: 'Telegram',       color: '#0284c7', bg: '#f0f9ff', staySec: 10 },
  youtube:   { name: 'YouTube',        color: '#dc2626', bg: '#fef2f2', staySec: 15 },
  facebook:  { name: 'Facebook',       color: '#1877f2', bg: '#eff6ff', staySec: 10 },
  tiktok:    { name: 'TikTok',         color: '#7c3aed', bg: '#f5f3ff', staySec: 12 },
  instagram: { name: 'Instagram',      color: '#db2777', bg: '#fdf2f8', staySec: 10 },
  x:         { name: 'X (Twitter)',    color: '#0f172a', bg: '#f1f5f9', staySec: 10 },
  whatsapp:  { name: 'WhatsApp',       color: '#16a34a', bg: '#f0fdf4', staySec: 10 },
  discord:   { name: 'Discord',        color: '#4f46e5', bg: '#eef2ff', staySec: 10 },
  threads:   { name: 'Threads',        color: '#27272a', bg: '#f4f4f5', staySec: 10 },
  linkedin:  { name: 'LinkedIn',       color: '#0a66c2', bg: '#eff6ff', staySec: 10 },
  pinterest: { name: 'Pinterest',      color: '#e60023', bg: '#fff1f2', staySec: 10 },
  app:       { name: 'App Install',    color: '#0d9488', bg: '#f0fdfa', staySec: 15 },
  survey:    { name: 'Survey / Form',  color: '#d97706', bg: '#fffbeb', staySec: 15 }
};
const PLATFORM_NAMES = Object.fromEntries(Object.entries(PLATFORM_CONFIG).map(([k, v]) => [k, v.name]));
const PLATFORM_ACTIONS = {
  website:   ['Website Visit & Stay', 'Direct Link Click & View', 'Website Sign Up / Register', 'Article Read & Code Collect'],
  telegram:  ['Channel / Group Join', 'Bot Start & Use', 'Post Reaction & View', 'Mini App Open & Task'],
  youtube:   ['Follow / Subscribe', 'Like & Comment', 'Video Watch / View', 'Shorts Watch & Like'],
  facebook:  ['Follow / Subscribe', 'Like & Comment', 'Share / Post', 'Group Join'],
  tiktok:    ['Follow / Subscribe', 'Like & Comment', 'Video Watch / View', 'Repost / Favorite'],
  instagram: ['Follow / Subscribe', 'Like & Comment', 'Reel Watch & Like'],
  x:         ['Follow / Subscribe', 'Like & Comment', 'Share / Post'],
  whatsapp:  ['Channel Follow & React', 'Group Join'],
  discord:   ['Server Join & Verify', 'Chat / React'],
  threads:   ['Follow / Subscribe', 'Like & Comment', 'Share / Post'],
  linkedin:  ['Follow / Connect', 'Like & Comment', 'Share / Post'],
  pinterest: ['Follow / Subscribe', 'Pin Save & Like'],
  app:       ['App Install & Open', 'Play Store Rating & Review'],
  survey:    ['Survey / Form Submit', 'Website Sign Up / Register']
};

const TASK_PRESET_RULES = {
  bn: {
    website: {
      'Website Visit & Stay': '১. প্রদত্ত লিংকে ক্লিক করে ওয়েবসাইটে প্রবেশ করুন।\n২. কমপক্ষে ১–২ মিনিট পেজটি স্ক্রল করে ভিজিট করুন।\n৩. নির্দেশনা অনুযায়ী স্ক্রিনশট বা কোড প্রুফ হিসেবে দিন।',
      'Direct Link Click & View': '১. ডিরেক্ট লিংকে ক্লিক করে পেজটি লোড হওয়া পর্যন্ত অপেক্ষা করুন।\n২. ৩০–৬০ সেকেন্ড অবস্থান করে স্ক্রল করুন।\n৩. পেজটি খোলা অবস্থার স্ক্রিনশট জমা দিন।',
      'Website Sign Up / Register': '১. লিংকে গিয়ে সঠিক তথ্য দিয়ে Sign Up করুন।\n২. লগইন করে ড্যাশবোর্ডের স্ক্রিনশট নিন।\n৩. রেজিস্টার করা নাম বা ইউজারনেম লিখুন।',
      _default: '১. ওয়েবসাইট লিংকে গিয়ে নির্দেশনা অনুযায়ী কাজ সম্পন্ন করুন।\n২. প্রমাণ হিসেবে স্পষ্ট স্ক্রিনশট ও তথ্য জমা দিন।'
    },
    telegram: {
      'Bot Start & Use': '১. টেলিগ্রাম বটের লিংকে গিয়ে Start চাপুন।\n২. বটের ওয়েলকাম মেসেজ আসলে স্ক্রিনশট নিন।\n৩. আপনার টেলিগ্রাম @username দিন।',
      'Channel / Group Join': '১. চ্যানেল বা গ্রুপটি Join করুন।\n২. সাম্প্রতিক ২–৩টি পোস্ট দেখুন ও লিভ নেবেন না।\n৩. জয়েন করা অবস্থার স্ক্রিনশট ও @username দিন।',
      _default: '১. টেলিগ্রাম লিংকে প্রবেশ করে কাজটি সম্পন্ন করুন।\n২. স্ক্রিনশট ও @username প্রুফ হিসেবে দিন।'
    },
    youtube: {
      'Follow / Subscribe': '১. একটি ভিডিও ১ মিনিট দেখুন।\n২. চ্যানেলটি Subscribe করে বেল আইকন চালু করুন।\n৩. Subscribe করার স্ক্রিনশট ও চ্যানেলের নাম দিন।',
      'Like & Comment': '১. ভিডিওটি ১ মিনিট দেখে Like দিন ও সুন্দর কমেন্ট করুন।\n২. লাইক ও কমেন্টসহ স্ক্রিনশট জমা দিন।',
      'Video Watch / View': '১. ভিডিওটি নির্দেশিত সময় অনুযায়ী দেখুন।\n২. টাইমলাইনসহ শেষ অংশের স্ক্রিনশট দিন।',
      _default: '১. ইউটিউব লিংকে গিয়ে নির্দেশনা অনুযায়ী কাজ করুন।\n২. স্ক্রিনশট ও প্রাসঙ্গিক তথ্য প্রুফ দিন।'
    },
    facebook: { _default: '১. ফেসবুক লিংকে গিয়ে নির্দেশিত Follow / Like / Comment / Share করুন।\n২. স্ক্রিনশট ও আপনার ফেসবুক প্রোফাইল নাম দিন।' },
    tiktok: { _default: '১. টিকটক লিংকে গিয়ে কাজটি সম্পন্ন করুন।\n২. স্ক্রিনশট ও আপনার @username প্রুফ হিসেবে দিন।' },
    instagram: { _default: '১. ইনস্টাগ্রাম লিংকে গিয়ে কাজটি সম্পন্ন করুন।\n২. স্ক্রিনশট ও আপনার @username প্রুফ হিসেবে দিন।' },
    x: { _default: '১. X (Twitter) লিংকে গিয়ে কাজটি সম্পন্ন করুন।\n২. স্ক্রিনশট ও আপনার @username প্রুফ হিসেবে দিন।' },
    whatsapp: { _default: '১. হোয়াটসঅ্যাপ চ্যানেল/গ্রুপে Follow / Join করুন।\n২. স্ক্রিনশট ও আপনার নাম/নম্বরের শেষ ৪ ডিজিট দিন।' },
    discord: { _default: '১. Discord সার্ভারে Join ও Verify করুন।\n২. স্ক্রিনশট ও আপনার Discord username দিন।' },
    threads: { _default: '১. Threads লিংকে কাজ সম্পন্ন করে স্ক্রিনশট ও @username দিন।' },
    linkedin: { _default: '১. LinkedIn লিংকে কাজ সম্পন্ন করে স্ক্রিনশট ও প্রোফাইল নাম দিন।' },
    pinterest: { _default: '১. Pinterest লিংকে কাজ সম্পন্ন করে স্ক্রিনশট ও @username দিন।' },
    app: { _default: '১. অ্যাপটি ইনস্টল/ওপেন করে নির্দেশনা অনুযায়ী কাজ করুন।\n২. স্ক্রিনশট ও প্রাসঙ্গিক তথ্য জমা দিন।' },
    survey: { _default: '১. ফর্ম/সার্ভে সম্পূর্ণ সাবমিট করুন।\n২. Thank You পেজের স্ক্রিনশট ও ব্যবহৃত নাম/ইমেইল দিন।' }
  },
  en: {
    website: {
      'Website Visit & Stay': '1. Open the website link and wait until it loads.\n2. Scroll and stay on the page for 1–2 minutes.\n3. Upload a screenshot or requested code as proof.',
      'Direct Link Click & View': '1. Open the link and stay 30–60 seconds scrolling.\n2. Take a clear screenshot and submit.',
      'Website Sign Up / Register': '1. Sign up with valid details on the website.\n2. Screenshot the logged-in dashboard and provide your username.',
      _default: '1. Visit the website and complete the instructed steps.\n2. Submit clear screenshot and requested details.'
    },
    telegram: {
      'Bot Start & Use': '1. Open the Telegram bot and press Start.\n2. Screenshot the welcome menu and enter your @username.',
      'Channel / Group Join': '1. Join the Telegram channel or group and stay active.\n2. Submit joined screenshot and your @username.',
      _default: '1. Complete the Telegram task as instructed.\n2. Upload screenshot and your @username.'
    },
    youtube: { _default: '1. Watch the video as instructed, then Subscribe / Like / Comment.\n2. Submit clear screenshot and your channel name.' },
    facebook: { _default: '1. Complete the Facebook Follow / Like / Comment / Share.\n2. Submit screenshot and your profile name.' },
    tiktok: { _default: '1. Complete the TikTok task as instructed.\n2. Submit screenshot and your @username.' },
    instagram: { _default: '1. Complete the Instagram task as instructed.\n2. Submit screenshot and your @username.' },
    x: { _default: '1. Complete the X (Twitter) task.\n2. Submit screenshot and your @username.' },
    whatsapp: { _default: '1. Join/Follow the WhatsApp channel or group.\n2. Submit screenshot and last 4 digits of your number.' },
    discord: { _default: '1. Join & Verify in the Discord server.\n2. Submit screenshot and your Discord username.' },
    threads: { _default: '1. Complete the Threads task and submit screenshot + @username.' },
    linkedin: { _default: '1. Complete the LinkedIn task and submit screenshot + profile name.' },
    pinterest: { _default: '1. Complete the Pinterest task and submit screenshot + @username.' },
    app: { _default: '1. Install/open the app as instructed.\n2. Submit screenshot and required details.' },
    survey: { _default: '1. Complete and submit the survey/form.\n2. Screenshot the Thank You page and share used name/email.' }
  }
};

let svgUid = 0;
function getPlatformLogoSvg(platform, size = 18) {
  const s = Number(size) || 18, uid = ++svgUid;
  const igId = `igGrad_${uid}`, ngId = `ngGrad_${uid}`, mrId = `mrGrad_${uid}`;
  const bodies = {
    website: `<circle cx="12" cy="12" r="10" fill="#10B981"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>`,
    telegram: `<circle cx="12" cy="12" r="11" fill="#26A5E4"/><path d="M17.3 7.6 5.8 12c-.8.3-.8.8-.1 1l2.9.9 6.8-4.3c.3-.2.6-.1.4.1l-5.5 5-.2 3c.3 0 .5-.1.7-.3l1.7-1.6 3.5 2.6c.6.4 1.1.2 1.3-.6l2.3-10.8c.2-.9-.3-1.3-1-1z" fill="#fff"/>`,
    youtube: `<rect x="1.5" y="4.5" width="21" height="15" rx="4.2" fill="#FF0000"/><path d="M10 9.2v5.6l5-2.8-5-2.8z" fill="#fff"/>`,
    facebook: `<circle cx="12" cy="12" r="11" fill="#1877F2"/><path d="M15.4 12.8l.4-2.7h-2.6V8.4c0-.7.4-1.4 1.5-1.4h1.2V4.7s-1.1-.2-2.1-.2c-2.2 0-3.6 1.3-3.6 3.7v2H7.8v2.7h2.4v6.6h3v-6.6h2.2z" fill="#fff"/>`,
    tiktok: `<rect x="2" y="2" width="20" height="20" rx="6" fill="#0F0F0F"/><path d="M16.5 8.5a3.7 3.7 0 0 1-2.5-2.8V5h-2.3v9.2a2.1 2.1 0 1 1-1.5-2V9.8a4.4 4.4 0 1 0 3.8 4.4V9.6a5.8 5.8 0 0 0 3.5 1.1V8.5h-1z" fill="#25F4EE"/><path d="M16 8.2a3.7 3.7 0 0 1-2.5-2.8V5h-1.8v9.2a2.1 2.1 0 1 1-1.5-2V9.8a4.4 4.4 0 1 0 3.8 4.4V9.3a5.8 5.8 0 0 0 3 1V8.2h-1z" fill="#FE2C55" opacity="0.9"/><path d="M16.2 8.4a3.7 3.7 0 0 1-2.5-2.8V5h-2v9.2a2.1 2.1 0 1 1-1.5-2V9.8a4.4 4.4 0 1 0 3.8 4.4V9.4a5.8 5.8 0 0 0 3.2 1.1V8.4h-1z" fill="#fff"/>`,
    instagram: `<defs><linearGradient id="${igId}" x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse"><stop stop-color="#F58529"/><stop offset="0.5" stop-color="#DD2A7B"/><stop offset="1" stop-color="#515BD4"/></linearGradient></defs><rect x="2" y="2" width="20" height="20" rx="6" fill="url(#${igId})"/><rect x="6.2" y="6.2" width="11.6" height="11.6" rx="3.4" stroke="#fff" stroke-width="1.8"/><circle cx="12" cy="12" r="2.7" stroke="#fff" stroke-width="1.8"/><circle cx="16.2" cy="7.8" r="1" fill="#fff"/>`,
    x: `<rect x="2" y="2" width="20" height="20" rx="5.5" fill="#0F172A"/><path d="M16.9 6.5h2l-4.4 5 5.1 6.8h-4l-3.1-4.1-3.6 4.1h-2l4.7-5.4L6.7 6.5h4.1l2.8 3.7 3.3-3.7zm-.7 10.6h1.1L9.9 7.6H8.7l7.5 9.5z" fill="#fff"/>`,
    whatsapp: `<circle cx="12" cy="12" r="11" fill="#25D366"/><path d="M17.2 14.7c-.3-.1-1.7-.8-2-.9-.3-.1-.5-.1-.7.1-.2.3-.7.9-.9 1.1-.2.2-.3.2-.6.1-.3-.1-1.2-.4-2.3-1.4-.9-.8-1.4-1.7-1.6-2-.2-.3 0-.4.1-.6.1-.1.3-.3.4-.5.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5-.1-.1-.7-1.6-.9-2.2-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.2.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.7-.7 1.9-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.6-.3z" fill="#fff"/>`,
    discord: `<rect x="2" y="2" width="20" height="20" rx="6" fill="#5865F2"/><path d="M16.8 8.3a10.4 10.4 0 0 0-2.6-.8l-.3.6a9.5 9.5 0 0 0-3.8 0l-.3-.6a10.4 10.4 0 0 0-2.6.8C5.6 10.7 5.1 13 5.4 15.3a10.5 10.5 0 0 0 3.2 1.6l.6-1a6.7 6.7 0 0 1-1-.5l.2-.2a7.6 7.6 0 0 0 7.2 0l.2.2c-.3.2-.7.4-1 .5l.6 1a10.5 10.5 0 0 0 3.2-1.6c.4-2.6-.2-4.9-1.8-7zm-7 5.5c-.6 0-1.1-.6-1.1-1.3s.5-1.3 1.1-1.3 1.1.6 1.1 1.3-.5 1.3-1.1 1.3zm4.4 0c-.6 0-1.1-.6-1.1-1.3s.5-1.3 1.1-1.3 1.1.6 1.1 1.3-.5 1.3-1.1 1.3z" fill="#fff"/>`,
    threads: `<rect x="2" y="2" width="20" height="20" rx="6" fill="#18181B"/><path d="M12.3 16.8c-2.8 0-4.8-1.9-4.8-4.8s2-4.8 4.8-4.8c2 0 3.7.9 4.4 2.5l-1.5.7c-.5-1-1.5-1.6-2.9-1.6-1.9 0-3.2 1.3-3.2 3.2s1.3 3.2 3.2 3.2c1.4 0 2.5-.6 2.7-1.8.1-.9-.3-1.5-1.3-1.5-.6 0-1.1.3-1.3.8l-1.4-.5c.4-1.1 1.4-1.8 2.8-1.8 1.9 0 3.1 1.2 2.9 3.2-.3 2.1-2 3.4-4.4 3.4z" fill="#fff"/>`,
    linkedin: `<rect x="2" y="2" width="20" height="20" rx="4.5" fill="#0A66C2"/><path d="M8.1 17.5H5.7v-7.8h2.4v7.8zM6.9 8.6a1.4 1.4 0 1 1 0-2.8 1.4 1.4 0 0 1 0 2.8zm11.4 8.9h-2.4v-3.8c0-.9 0-2.1-1.3-2.1s-1.5 1-1.5 2v3.9h-2.4v-7.8H13v1.1h.1c.3-.6 1.1-1.3 2.3-1.3 2.5 0 2.9 1.6 2.9 3.7v4.3z" fill="#fff"/>`,
    pinterest: `<circle cx="12" cy="12" r="11" fill="#E60023"/><path d="M12.2 6.2c-3.3 0-5 2.3-5 4.3 0 1.2.5 2.2 1.5 2.6.2.1.3 0 .4-.2l.2-.9c0-.1 0-.2-.1-.4-.3-.4-.5-.9-.5-1.5 0-1.9 1.4-3.5 3.6-3.5 1.9 0 3 1.2 3 2.8 0 2.1-.9 3.8-2.3 3.8-.8 0-1.3-.6-1.1-1.4.2-.9.6-1.9.6-2.5 0-.6-.3-1.1-1-1.1-.8 0-1.4.8-1.4 1.9 0 .7.2 1.1.2 1.1l-1 4.1c-.2.9-.1 2 0 2.2.1.1.1.1.2 0 .1-.1 1-1.2 1.3-2.3l.5-1.9c.3.5 1 1 1.8 1 2.4 0 4-2.2 4-5.1 0-2.2-1.9-4.3-4.9-4.3z" fill="#fff"/>`,
    app: `<rect x="2" y="2" width="20" height="20" rx="5.5" fill="#0F766E"/><path d="M7.5 6.8l9.8 5.2-9.8 5.2V6.8z" fill="#34D399"/><path d="M7.5 6.8l6.3 5.2-6.3 5.2V6.8z" fill="#fff" opacity="0.9"/>`,
    survey: `<rect x="2" y="2" width="20" height="20" rx="5.5" fill="#D97706"/><path d="M8 8.5h8M8 12h8M8 15.5h5" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="16.5" cy="15.5" r="1.4" fill="#fff"/>`,
    monetag: `<rect x="2" y="2" width="20" height="20" rx="6" fill="#2563EB"/><path d="M6.5 16.5V7.5l3.3 4.6L12 8.7l2.2 3.4 3.3-4.6v9" stroke="#FCD34D" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`,
    adsgram: `<rect x="2" y="2" width="20" height="20" rx="6" fill="#7C3AED"/><path d="M9.5 7.8v8.4l7-4.2-7-4.2z" fill="#fff"/>`,
    bkash: `<rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#E2136E"/><path d="M6.2 7.2 12.1 12 10.6 15.6 6.2 7.2Z" fill="#fff"/><path d="M12.1 12 17.8 8.1 15.1 12.7 12.1 12Z" fill="#FFCADF"/><path d="M10.6 15.6 15.1 12.7 14 16.9 10.6 15.6Z" fill="#fff"/><path d="M12.1 12 13.8 6.9 17.8 8.1 12.1 12Z" fill="#fff" opacity="0.92"/><circle cx="16.9" cy="15.2" r="1.3" fill="#fff"/>`,
    nagad: `<defs><linearGradient id="${ngId}" x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse"><stop stop-color="#ED1C24"/><stop offset="1" stop-color="#F7941D"/></linearGradient></defs><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="url(#${ngId})"/><path d="M12.3 5.4c3.6 0 6.2 2.7 6.2 6.2 0 3.7-2.8 6.8-6.5 7 1.9-1.1 3-2.9 3-4.8 0-2.3-1.7-4-4-4-1.5 0-2.9.8-3.7 2.1.1-3.6 2-6.5 5-6.5Z" fill="#fff"/><path d="M11.6 10.7c1.9 0 3.2 1.3 3.2 3.1 0 1.9-1.5 3.4-3.7 3.7-2.6-.3-4.6-2.3-4.6-4.7 0-.8.2-1.5.5-2.1.8 1.2 2.1 1.9 3.6 1.9.4 0 .7 0 1-.1-.7-.4-1.1-1-1.1-1.8 0 0 .5 0 1.1 0Z" fill="#FFF3CD"/>`,
    recharge: `<defs><linearGradient id="${mrId}" x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse"><stop stop-color="#0284C7"/><stop offset="1" stop-color="#10B981"/></linearGradient></defs><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="url(#${mrId})"/><rect x="7.5" y="4.5" width="9" height="15" rx="2" fill="#fff" opacity="0.22" stroke="#fff" stroke-width="1.6"/><path d="M12.7 7.6 9.8 12.2h2.3l-.8 4.2 3-4.6h-2.3l.7-4.2Z" fill="#fff"/>`,
    usdt: `<circle cx="12" cy="12" r="11" fill="#26A17B"/><path d="M13.3 10.7V8.8h3.4V6.5H7.3v2.3h3.4v1.9c-2.9.2-5 .8-5 1.6s2.1 1.4 5 1.6v4.6h2.6v-4.6c2.9-.2 5-.8 5-1.6s-2.1-1.4-5-1.6zm-1.3 2.8c-2.5 0-4.4-.5-4.4-1s1.9-1 4.4-1 4.4.5 4.4 1-1.9 1-4.4 1z" fill="#fff"/>`,
    all: `<rect x="2" y="2" width="20" height="20" rx="6" fill="#0F172A"/><rect x="6" y="6" width="5" height="5" rx="1.2" fill="#38BDF8"/><rect x="13" y="6" width="5" height="5" rx="1.2" fill="#fff"/><rect x="6" y="13" width="5" height="5" rx="1.2" fill="#fff"/><rect x="13" y="13" width="5" height="5" rx="1.2" fill="#34D399"/>`
  };
  return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" aria-hidden="true">${bodies[platform] || bodies.website}</svg>`;
}

function getPaymentLogoKey(method) {
  const m = String(method || '').toLowerCase();
  if (m.includes('bkash')) return 'bkash';
  if (m.includes('nagad')) return 'nagad';
  if (m.includes('recharge') || m.includes('flexiload') || m.includes('mobile')) return 'recharge';
  if (m.includes('usdt') || m.includes('ton') || m.includes('binance')) return 'usdt';
  return 'website';
}

const getPaymentLogoSvg = (method, size = 18) => getPlatformLogoSvg(getPaymentLogoKey(method), size);

function getNavIconSvg(name) {
  const paths = {
    home: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z"/>',
    tasks: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 12h18"/>',
    create: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
    profile: '<rect x="2" y="6" width="20" height="13" rx="2.5"/><path d="M16 12.5h4M2 10h20"/>'
  };
  return paths[name] ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>` : '';
}

// ৪. ফরম্যাটিং, টাইমআউট, সিকিউরিটি ও হেল্পার
const round2 = n => Math.round((Number(n) || 0) * 100) / 100;
const getUsdtRate = () => Math.max(1, round2(AppState.settings?.usdtRate || 120));
const bdtToUsdt = bdt => (Number(bdt) || 0) / getUsdtRate();
const usdtToBdt = usdt => round2((Number(usdt) || 0) * getUsdtRate());
const formatUsdtNumber = val => { const v = Number(val) || 0; return v === 0 ? '0.00' : Math.abs(v) < 0.1 ? v.toFixed(4) : Math.abs(v) < 1 ? v.toFixed(3) : v.toFixed(2); };
const moneyBdt = n => `৳ ${round2(n).toFixed(2)}`;
const moneyUsdt = n => `$${formatUsdtNumber(bdtToUsdt(n))} USDT`;
const money = n => AppState.currency === 'USDT' ? moneyUsdt(n) : moneyBdt(n);
const moneyDual = n => AppState.currency === 'USDT' ? `${moneyUsdt(n)} (${moneyBdt(n)})` : `${moneyBdt(n)} ($${formatUsdtNumber(bdtToUsdt(n))})`;
const getTodayKey = () => new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10);
const escapeHtml = str => String(str || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const isSafeProofImage = src => typeof src === 'string' && /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(src);
const cleanTgHandle = raw => String(raw || '').trim().replace(/^@+/, '').replace(/^https?:\/\/t\.me\//i, '');
const isAdminUser = () => AppState.isAdmin === true;
const getMinTaskRewardLimit = () => Math.max(1, round2(AppState.settings.minTaskReward || 1));
const getTaskStaySeconds = p => PLATFORM_CONFIG[p]?.staySec || 12;
const setElVisible = (el, v, d = 'block') => { if (el) { el.classList.toggle('hidden-box', !v); el.style.display = v ? d : 'none'; } };
const haptic = (type = 'light') => { try { (type === 'success' || type === 'error') ? tg?.HapticFeedback?.notificationOccurred(type) : tg?.HapticFeedback?.impactOccurred(type); } catch {} };
const invalidateTasksCache = () => { AppState.lastTasksFetchAt = 0; try { localStorage.removeItem(CACHE_KEYS.TASKS); } catch {} };
const saveMySubsCache = () => { if (AppState.user?.id) writeJsonCache(`${CACHE_KEYS.MYSUBS}_${AppState.user.id}`, AppState.mySubs || {}); };

function withTimeout(promise, ms = 9000, errMsg = 'Connection timeout') {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(errMsg)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

function normalizeUrl(raw) {
  let url = String(raw || '').trim();
  if (!url || /^(javascript|data|vbscript|file|blob):/i.test(url)) return null;
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  try {
    const p = new URL(url);
    return (p.protocol === 'http:' || p.protocol === 'https:') && p.hostname?.includes('.') ? p.href : null;
  } catch { return null; }
}

async function computeSha256(text) {
  try {
    if (window.crypto?.subtle) {
      const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
      return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {}
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57, s = String(text);
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  return (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16) + '_' + s.length;
}

const getUsedProofHashes = () => AppState.user?.id ? readJsonCache(`used_proof_hashes_${AppState.user.id}`, []) : [];
function saveUsedProofHashes(newHashes) {
  if (!AppState.user?.id || !newHashes?.length) return;
  writeJsonCache(`used_proof_hashes_${AppState.user.id}`, Array.from(new Set([...getUsedProofHashes(), ...newHashes])).slice(-250));
}

function isSpamOrFakeText(text) {
  const c = String(text || '').trim();
  if (c.length < 3 || /(.)\1{4,}/.test(c)) return true;
  return ['done', 'ok', 'okk', 'okay', 'complete', 'completed', 'test', 'nice', 'good', 'yes', 'হয়েছে', 'কাজ শেষ', 'ডান'].includes(c.toLowerCase());
}

function getPresetTaskRule(platform, action) {
  const lg = TASK_PRESET_RULES[AppState.lang] || TASK_PRESET_RULES.bn;
  const grp = lg[platform] || lg.website;
  return grp[action] || grp._default || lg.website._default;
}

function parseTaskRulesAndNote(task) {
  const rawNote = String(task?.proofNote || '').trim();
  let rulesText = String(task?.rules || '').trim(), proofNoteText = rawNote, isCustomRule = task?.ruleMode === 'custom';
  if (rawNote.includes(CUSTOM_RULE_MARKER)) {
    isCustomRule = true;
    const after = rawNote.split(CUSTOM_RULE_MARKER)[1] || '';
    if (after.includes(PROOF_NOTE_MARKER)) {
      const parts = after.split(PROOF_NOTE_MARKER);
      rulesText = parts[0].trim();
      proofNoteText = (parts[1] || '').trim();
    } else {
      rulesText = after.trim();
      proofNoteText = t('proof_note_default');
    }
  } else if (!rulesText) {
    rulesText = getPresetTaskRule(task?.platform, task?.action);
  }
  return { rulesText, proofNoteText: proofNoteText || t('proof_note_default'), isCustomRule };
}

// ৫. UI কম্পোনেন্ট, ব্যালেন্স সেন্টারিং, 𝗠𝗶𝗰𝗿𝗼 𝗧𝗮𝘀𝗸𝘀𝗣𝗮𝘆 লোডার ও মডাল
function ensurePaymentUiStyles() {
  if ($('mt-payment-ui-css')) return;
  const st = document.createElement('style');
  st.id = 'mt-payment-ui-css';
  st.textContent = `
    /* উত্তোলন পেজের Current Balance মাঝখানে মাঝামাঝি */
    body[data-page="profile"] .wallet-hero-bal {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      gap: 4px;
      margin-top: 14px;
      padding: 14px 10px 4px;
      border-top: 1px dashed rgba(37, 99, 235, 0.22);
    }
    body[data-page="profile"] .wallet-hero-bal .hero-label {
      width: 100%;
      text-align: center;
      font-weight: 700;
      color: #475569;
    }
    body[data-page="profile"] .wallet-hero-bal .stat-num.js-balance {
      width: 100%;
      text-align: center;
      font-size: 27px;
      font-weight: 800;
      line-height: 1.2;
      letter-spacing: -0.02em;
      background: linear-gradient(100deg, #0f172a 0%, #2563eb 55%, #059669 100%);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
    }
    body[data-page="profile"] .wallet-hero-bal .usdt-sub-pill.js-balance-usdt {
      margin: 4px auto 0;
    }

    /* 𝗠𝗶𝗰𝗿𝗼 𝗧𝗮𝘀𝗸𝘀𝗣𝗮𝘆 লোডিং লোডার মডেল */
    .mt-loader-overlay {
      position: fixed;
      inset: 0;
      z-index: 9999;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: radial-gradient(circle at top, rgba(219, 234, 254, 0.96) 0%, rgba(238, 243, 251, 0.98) 65%, #eaf0f9 100%);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      opacity: 1;
      transition: opacity 0.28s ease, transform 0.28s ease;
    }
    .mt-loader-overlay.is-hidden {
      opacity: 0;
      transform: scale(1.02);
      pointer-events: none;
    }
    .mt-loader-card {
      width: 100%;
      max-width: 320px;
      background: linear-gradient(165deg, #ffffff 0%, #f8fafc 100%);
      border: 1px solid rgba(37, 99, 235, 0.16);
      border-radius: 26px;
      padding: 28px 22px 24px;
      text-align: center;
      box-shadow: 0 22px 48px rgba(15, 23, 42, 0.14), 0 4px 12px rgba(37, 99, 235, 0.08);
      animation: mtLoaderPop 0.24s ease-out;
    }
    @keyframes mtLoaderPop {
      from { opacity: 0; transform: translateY(10px) scale(0.96); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .mt-loader-orb {
      position: relative;
      width: 68px;
      height: 68px;
      margin: 0 auto 14px;
      border-radius: 22px;
      background: linear-gradient(135deg, #2563eb 0%, #4f46e5 55%, #10b981 100%);
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 12px 26px rgba(37, 99, 235, 0.28);
    }
    .mt-loader-orb::after {
      content: "";
      position: absolute;
      inset: -5px;
      border-radius: 25px;
      border: 2px solid rgba(37, 99, 235, 0.24);
      border-top-color: #10b981;
      border-right-color: #2563eb;
      animation: mtLoaderSpin 1.15s linear infinite;
    }
    @keyframes mtLoaderSpin {
      to { transform: rotate(360deg); }
    }
    .mt-loader-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 11px;
      border-radius: 999px;
      background: rgba(37, 99, 235, 0.1);
      color: #1d4ed8;
      font-size: 10.5px;
      font-weight: 800;
      letter-spacing: 0.03em;
      margin-bottom: 8px;
    }
    .mt-loader-brand {
      font-size: 21.5px;
      font-weight: 800;
      line-height: 1.25;
      color: #0f172a;
      margin-bottom: 4px;
    }
    .mt-loader-sub {
      font-size: 12px;
      font-weight: 600;
      color: #64748b;
      margin-bottom: 16px;
    }
    .mt-loader-bar {
      width: 100%;
      height: 6px;
      border-radius: 999px;
      background: #e2e8f0;
      overflow: hidden;
      margin-bottom: 11px;
    }
    .mt-loader-bar-fill {
      width: 48%;
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, #2563eb, #10b981, #4f46e5);
      animation: mtBarSlide 1.2s ease-in-out infinite;
    }
    @keyframes mtBarSlide {
      0% { transform: translateX(-110%); }
      50% { transform: translateX(65%); }
      100% { transform: translateX(220%); }
    }
    .mt-loader-status {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      font-size: 12px;
      font-weight: 700;
      color: #334155;
    }
    .mt-loader-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #10b981;
      box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.22);
      animation: mtDotPulse 1s ease-in-out infinite;
    }
    @keyframes mtDotPulse {
      0%, 100% { transform: scale(1); opacity: 1; }
      50% { transform: scale(0.75); opacity: 0.65; }
    }

    /* পেমেন্ট মেথড ও প্রুফ কার্ড */
    .pm-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin-top: 4px; }
    .pm-card {
      display: flex; align-items: center; gap: 9px; padding: 10px 11px; border-radius: 13px;
      border: 1.5px solid rgba(15, 23, 42, 0.11); background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
      color: #0f172a; font-size: 12.5px; font-weight: 800; cursor: pointer; text-align: left;
      box-shadow: 0 3px 8px rgba(15, 23, 42, 0.04); transition: transform 0.12s ease, border-color 0.15s ease, background 0.15s ease;
    }
    .pm-card:active { transform: scale(0.97); }
    .pm-card.active {
      border-color: #2563eb; background: linear-gradient(135deg, #eff6ff 0%, #ffffff 100%);
      box-shadow: 0 4px 12px rgba(37, 99, 235, 0.16); color: #1d4ed8;
    }
    .pm-card.active[data-method="bKash"] { border-color: #E2136E; background: linear-gradient(135deg, #fdf2f8 0%, #ffffff 100%); color: #be185d; box-shadow: 0 4px 12px rgba(226, 19, 110, 0.16); }
    .pm-card.active[data-method="Nagad"] { border-color: #ED1C24; background: linear-gradient(135deg, #fff7ed 0%, #ffffff 100%); color: #c2410c; box-shadow: 0 4px 12px rgba(237, 28, 36, 0.15); }
    .pm-card.active[data-method="Mobile Recharge"] { border-color: #0284C7; background: linear-gradient(135deg, #f0f9ff 0%, #ffffff 100%); color: #0369a1; box-shadow: 0 4px 12px rgba(2, 132, 199, 0.16); }
    .pm-card.active[data-method="TON / USDT"] { border-color: #059669; background: linear-gradient(135deg, #ecfdf5 0%, #ffffff 100%); color: #047857; box-shadow: 0 4px 12px rgba(5, 150, 105, 0.16); }
    .pm-card-icon { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .pm-card-name { line-height: 1.25; font-size: 12px; }
    .pm-inline-row { display: inline-flex; align-items: center; gap: 7px; min-width: 0; }
    .wd-stats-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin-bottom: 10px; }
    .wd-stat-pill {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      padding: 8px 11px; border-radius: 12px; font-size: 11.5px; font-weight: 800;
    }
    .wd-stat-done { background: rgba(5, 150, 105, 0.11); color: #047857; border: 1px solid rgba(5, 150, 105, 0.25); }
    .wd-stat-wait { background: rgba(217, 119, 6, 0.12); color: #b45309; border: 1px solid rgba(217, 119, 6, 0.26); }
    .wd-proof-card {
      display: flex; justify-content: space-between; align-items: flex-start; gap: 10px;
      padding: 11px 10px; border-radius: 12px; background: #f8fafc; border: 1px solid rgba(15, 23, 42, 0.07);
      margin-bottom: 8px;
    }
    .wd-proof-card:last-child { margin-bottom: 0; }
    .wd-proof-note {
      margin-top: 5px; padding: 5px 8px; border-radius: 8px; font-size: 11px; font-weight: 700;
      background: #e2e8f0; color: #334155; display: inline-block; word-break: break-word;
    }
    .wd-proof-note.is-paid { background: rgba(5, 150, 105, 0.12); color: #065f46; }
  `;
  document.head.appendChild(st);
}

function showAppLoader(statusText = t('loader_status_init')) {
  if (!document.body) return;
  ensurePaymentUiStyles();
  clearTimeout(AppState.loaderHideTimer);
  clearTimeout(AppState.loaderSafetyTimer);
  AppState.loaderShownAt = Date.now();

  let loader = $('mt-app-loader');
  if (!loader) {
    loader = document.createElement('div');
    loader.id = 'mt-app-loader';
    loader.className = 'mt-loader-overlay';
    loader.setAttribute('role', 'status');
    loader.setAttribute('aria-live', 'polite');
    loader.innerHTML = `
      <div class="mt-loader-card">
        <div class="mt-loader-orb" aria-hidden="true">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="6" width="18" height="13" rx="3.2" fill="rgba(255,255,255,0.22)" stroke="#ffffff" stroke-width="1.8"/>
            <path d="M13.2 9.2 9.8 13.4h2.5l-.7 3.4 3.6-4.2h-2.5l.5-3.4Z" fill="#ffffff"/>
          </svg>
        </div>
        <div class="mt-loader-pill">${t('loader_badge')}</div>
        <div class="mt-loader-brand">𝗠𝗶𝗰𝗿𝗼 𝗧𝗮𝘀𝗸𝘀𝗣𝗮𝘆</div>
        <div class="mt-loader-sub">${t('loader_subtitle')}</div>
        <div class="mt-loader-bar"><div class="mt-loader-bar-fill"></div></div>
        <div class="mt-loader-status"><span class="mt-loader-dot"></span><span id="mt-loader-text">${escapeHtml(statusText)}</span></div>
      </div>`;
    document.body.appendChild(loader);
  } else {
    loader.classList.remove('is-hidden');
    loader.style.display = 'flex';
    const txt = $('mt-loader-text');
    if (txt) txt.textContent = statusText;
  }

  // কোনো কারণে নেটওয়ার্ক আটকে গেলে সর্বোচ্চ ৪.৫ সেকেন্ড পর লোডার অটো বন্ধ হবে
  AppState.loaderSafetyTimer = setTimeout(() => hideAppLoader(true), 4500);
}

function updateAppLoaderText(statusText) {
  const txt = $('mt-loader-text');
  if (txt && statusText) txt.textContent = statusText;
}

function hideAppLoader(immediate = false) {
  clearTimeout(AppState.loaderSafetyTimer);
  clearTimeout(AppState.loaderHideTimer);
  const loader = $('mt-app-loader');
  if (!loader) return;

  const doHide = () => {
    loader.classList.add('is-hidden');
    setTimeout(() => {
      if (loader.classList.contains('is-hidden')) loader.style.display = 'none';
    }, 300);
  };

  if (immediate) {
    loader.style.display = 'none';
    loader.classList.add('is-hidden');
    return;
  }

  const elapsed = Date.now() - (AppState.loaderShownAt || 0);
  const minVisibleMs = 420;
  if (elapsed < minVisibleMs) {
    AppState.loaderHideTimer = setTimeout(doHide, minVisibleMs - elapsed);
  } else {
    doHide();
  }
}

function statusPill(status) {
  const map = { approved: ['approved', 'approved'], completed: ['approved', 'approved'], paid: ['approved', 'paid'], rejected: ['rejected', 'rejected'], cancelled: ['rejected', 'rejected'], paused: ['pending', 'paused'], active: ['approved', 'active'] };
  const [cls, key] = map[status] || ['pending', 'pending'];
  return `<span class="status-pill status-${cls}">${t('status_' + key)}</span>`;
}

function renderPlatformBadgeHtml(platform, actionText = '') {
  const label = (PLATFORM_CONFIG[platform] || PLATFORM_CONFIG.website).name + (actionText ? ` • ${actionText}` : '');
  return `<span class="platform-badge-wrap badge-${escapeHtml(platform)}">${getPlatformLogoSvg(platform, 15)}<span>${escapeHtml(label)}</span></span>`;
}

function renderAvatarSafe(el, user) {
  if (!el) return;
  const initial = escapeHtml((user?.name || 'U').charAt(0).toUpperCase()), safePhoto = normalizeUrl(user?.photo_url);
  if (safePhoto) {
    el.innerHTML = `<img src="${escapeHtml(safePhoto)}" alt="avatar">`;
    el.querySelector('img')?.addEventListener('error', () => { el.textContent = initial; }, { once: true });
  } else el.textContent = initial;
}

const renderSkeletonCards = (count = 3) => Array.from({ length: count }).map(() =>
  `<div class="task-card pro-task-card skeleton-card"><div class="skeleton-row"><div class="skeleton-pill"></div><div class="skeleton-pill sm"></div></div><div class="skeleton-line"></div><div class="skeleton-line short"></div></div>`
).join('');

function ensureGlobalModals() {
  ensurePaymentUiStyles();
  if (!$('toast')) { const el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; document.body.appendChild(el); }
  if (!$('img-modal')) {
    const m = document.createElement('div'); m.id = 'img-modal'; m.className = 'img-modal';
    m.innerHTML = `<button type="button" class="img-modal-close" aria-label="Close">✕</button><img id="img-modal-src" src="" alt="Proof Preview">`;
    document.body.appendChild(m);
  }
  const imgM = $('img-modal'), botM = $('bot-verify-modal');
  if (imgM && !imgM.dataset.boundClose) { imgM.dataset.boundClose = '1'; imgM.addEventListener('click', e => { if (e.target === imgM || e.target.classList.contains('img-modal-close')) imgM.style.display = 'none'; }); }
  if (botM && !botM.dataset.boundClose) { botM.dataset.boundClose = '1'; botM.addEventListener('click', e => { if (e.target === botM) closeBotVerifyModal(); }); }
}

function showToast(msg, isError = false) {
  ensureGlobalModals(); haptic(isError ? 'error' : 'success');
  const toast = $('toast'); if (!toast) return;
  toast.textContent = msg; toast.className = `toast ${isError ? 'toast-error' : 'toast-success'}`; toast.style.display = 'flex';
  clearTimeout(AppState.timers.toast);
  AppState.timers.toast = setTimeout(() => { toast.style.display = 'none'; }, 3200);
}

window.copyTextValue = async function(val, label = 'Text') {
  try { await navigator.clipboard.writeText(val); } catch {
    const i = document.createElement('input'); i.value = val; document.body.appendChild(i); i.select(); document.execCommand('copy'); i.remove();
  }
  showToast(t('copied', { label }));
};

function showConfirm(message, title = t('confirm_title')) {
  return new Promise(resolve => {
    const modal = $('confirm-modal');
    if (!modal) return resolve(window.confirm(message));
    $('confirm-title').textContent = title; $('confirm-message').textContent = message; modal.style.display = 'flex';
    const okBtn = $('confirm-ok'), cancelBtn = $('confirm-cancel');
    const onKey = e => { if (e.key === 'Escape') done(false); }, onBg = e => { if (e.target === modal) done(false); };
    const done = res => {
      modal.style.display = 'none'; okBtn.onclick = cancelBtn.onclick = null;
      modal.removeEventListener('click', onBg); document.removeEventListener('keydown', onKey); resolve(res);
    };
    okBtn.onclick = () => done(true); cancelBtn.onclick = () => done(false);
    modal.addEventListener('click', onBg); document.addEventListener('keydown', onKey);
  });
}

function showPrompt(message, title = t('prompt_title'), placeholder = t('prompt_placeholder'), defaultVal = '') {
  return new Promise(resolve => {
    const modal = $('prompt-modal');
    if (!modal) { const a = window.prompt(message, defaultVal); return resolve(a !== null ? a.trim() : null); }
    $('prompt-title').textContent = title; $('prompt-message').textContent = message;
    const input = $('prompt-input'); input.placeholder = placeholder; input.value = defaultVal; modal.style.display = 'flex';
    setTimeout(() => input.focus(), 60);
    const okBtn = $('prompt-ok'), cancelBtn = $('prompt-cancel');
    const onKey = e => { if (e.key === 'Escape') done(null); else if (e.key === 'Enter') { e.preventDefault(); done(input.value.trim()); } };
    const onBg = e => { if (e.target === modal) done(null); };
    const done = res => {
      modal.style.display = 'none'; okBtn.onclick = cancelBtn.onclick = null;
      modal.removeEventListener('click', onBg); document.removeEventListener('keydown', onKey); resolve(res);
    };
    okBtn.onclick = () => done(input.value.trim()); cancelBtn.onclick = () => done(null);
    modal.addEventListener('click', onBg); document.addEventListener('keydown', onKey);
  });
}

window.openExternalLink = function(rawUrl) {
  const safeUrl = normalizeUrl(rawUrl);
  if (!safeUrl) return showToast(t('invalid_link'), true);
  if (tg) safeUrl.includes('t.me/') ? tg.openTelegramLink(safeUrl) : tg.openLink(safeUrl);
  else window.open(safeUrl, '_blank', 'noopener,noreferrer');
};

window.zoomProof = function(src) {
  if (!isSafeProofImage(src)) return;
  ensureGlobalModals();
  const modal = $('img-modal'), img = $('img-modal-src');
  if (modal && img) { img.src = src; modal.style.display = 'flex'; }
};

// ৬. টপবার, কারেন্সি, নেভিগেশন ও সফট রাউটার
window.toggleAppCurrency = function() {
  haptic('light');
  AppState.currency = AppState.currency === 'BDT' ? 'USDT' : 'BDT';
  try { localStorage.setItem(CACHE_KEYS.CURRENCY, AppState.currency); } catch {}
  syncCurrencyToggleUI(); updateBalanceUI(); refreshActivePageUI();
  showToast(AppState.currency === 'USDT' ? t('currency_usdt', { rate: getUsdtRate() }) : t('currency_bdt'));
};

function ensureTopbarControls() {
  document.querySelectorAll('.topbar').forEach(tb => {
    if (tb.querySelector('.topbar-right')) return;
    const balPill = tb.querySelector('.balance-pill'); if (!balPill) return;
    const wrap = document.createElement('div'); wrap.className = 'topbar-right';
    const langBtn = document.createElement('button'); langBtn.type = 'button'; langBtn.className = 'lang-toggle-btn js-lang-toggle'; langBtn.title = 'বাংলা / English'; langBtn.onclick = toggleAppLanguage;
    const currBtn = document.createElement('button'); currBtn.type = 'button'; currBtn.className = 'currency-toggle-btn js-currency-toggle'; currBtn.title = 'BDT / USDT'; currBtn.onclick = toggleAppCurrency;
    tb.insertBefore(wrap, balPill); wrap.append(langBtn, currBtn, balPill);
  });
  syncLangToggleUI(); syncCurrencyToggleUI();
}

function syncCurrencyToggleUI() {
  document.querySelectorAll('.js-currency-toggle').forEach(b => {
    const isU = AppState.currency === 'USDT';
    b.classList.toggle('is-usdt', isU);
    b.innerHTML = isU ? `${getPlatformLogoSvg('usdt', 13)}<span>USDT</span>` : '<span>৳ BDT</span>';
  });
}

function updateBalanceUI() {
  const bal = AppState.user?.balance || 0, nextText = money(bal);
  document.querySelectorAll('.js-balance').forEach(el => {
    if (el.textContent !== nextText) {
      const had = el.dataset.hasBal === '1'; el.textContent = nextText; el.dataset.hasBal = '1';
      if (had) { el.classList.remove('is-popping'); void el.offsetWidth; el.classList.add('is-popping'); }
    }
  });
  document.querySelectorAll('.js-balance-bdt').forEach(el => { el.textContent = moneyBdt(bal); });
  document.querySelectorAll('.js-balance-usdt').forEach(el => { el.textContent = t('usdt_eq_lbl', { usdt: moneyUsdt(bal), rate: getUsdtRate() }); });
}

function updateNewsTickerUI() {
  const text = AppState.settings.newsTicker || DEFAULT_SETTINGS.newsTicker;
  document.querySelectorAll('.js-news-ticker').forEach(el => { if (el.textContent !== text) el.textContent = text; });
}

function renderBottomNav() {
  const nav = document.querySelector('.bottom-nav'); if (!nav) return;
  const page = document.body.dataset.page, activeKey = page === 'admin' ? 'profile' : page;
  nav.innerHTML = [
    ['index.html', 'home', t('nav_home')], ['tasks.html', 'tasks', t('nav_tasks')],
    ['create.html', 'create', t('nav_create')], ['profile.html', 'profile', t('nav_profile')]
  ].map(([href, key, label]) => `<a href="${href}" class="nav-item ${activeKey === key ? 'active' : ''}" data-nav="${key}"><span class="nav-icon-wrap">${getNavIconSvg(key)}</span><span class="nav-label">${label}</span></a>`).join('');
}

const getPageNameFromUrl = urlObj => { const f = (urlObj.pathname.split('/').pop() || '').toLowerCase(); return Object.prototype.hasOwnProperty.call(SPA_PAGE_MAP, f) ? SPA_PAGE_MAP[f] : null; };

function closeAllOverlays() {
  closeTaskDetailView(false); closeWalletView(false); closeBotVerifyModal();
  ['confirm-modal', 'prompt-modal', 'img-modal'].forEach(id => { const el = $(id); if (el) el.style.display = 'none'; });
  document.body.style.overflow = '';
  document.documentElement.style.overflow = '';
}

const clearPageTimers = () => { clearInterval(AppState.timers.adCooldown); clearInterval(AppState.timers.monetagCooldown); clearInterval(AppState.timers.taskStay); };

async function fetchPageHtml(pathname) {
  if (AppState.pageHtmlCache[pathname]) return AppState.pageHtmlCache[pathname];
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 5500);
  try {
    const res = await fetch(pathname, { credentials: 'same-origin', signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (AppState.pageHtmlCache[pathname] = await res.text());
  } finally { clearTimeout(timer); }
}

function prefetchMainPages() {
  if (window.location.protocol === 'file:') return;
  const curFile = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase(), baseDir = window.location.pathname.replace(/[^/]*$/, '');
  const run = () => ['index.html', 'tasks.html', 'create.html', 'profile.html'].forEach(f => { if (f !== curFile && !AppState.pageHtmlCache[baseDir + f]) fetchPageHtml(baseDir + f).catch(() => {}); });
  typeof requestIdleCallback === 'function' ? requestIdleCallback(run, { timeout: 2000 }) : setTimeout(run, 650);
}

async function navigateToPage(rawHref, pushState = true) {
  let targetUrl; try { targetUrl = new URL(rawHref, window.location.href); } catch { return; }
  if (targetUrl.origin !== window.location.origin) { window.location.href = targetUrl.href; return; }
  const nextPage = getPageNameFromUrl(targetUrl);
  if (!nextPage || window.location.protocol === 'file:' || document.body.dataset.page === 'admin') { window.location.href = targetUrl.href; return; }

  const curFull = window.location.pathname + window.location.search + window.location.hash;
  const tgtFull = targetUrl.pathname + targetUrl.search + targetUrl.hash;
  closeAllOverlays();
  if (curFull === tgtFull && document.body.dataset.page === nextPage) {
    haptic('light');
    targetUrl.hash ? document.querySelector(targetUrl.hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' }) : window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  haptic('light'); clearPageTimers();
  const token = ++AppState.navToken;
  AppState.isNavigating = true;
  try {
    const htmlStr = await fetchPageHtml(targetUrl.pathname);
    if (token !== AppState.navToken) return;
    const doc = new DOMParser().parseFromString(htmlStr, 'text/html');
    const newMain = doc.querySelector('main.container'), curMain = document.querySelector('main.container');
    if (!newMain || !curMain) throw new Error('Main container missing');

    document.querySelectorAll('#view-deposit, #view-withdraw').forEach(el => el.remove());
    curMain.replaceWith(document.importNode(newMain, true));
    const newTitle = doc.querySelector('.topbar-title'), curTitle = document.querySelector('.topbar-title');
    if (newTitle && curTitle) curTitle.innerHTML = newTitle.innerHTML;
    if (doc.title) document.title = doc.title;

    if (nextPage === 'profile') {
      const navEl = document.querySelector('.bottom-nav');
      ['#view-deposit', '#view-withdraw'].forEach(sel => {
        const vn = doc.querySelector(sel);
        if (vn) { const imp = document.importNode(vn, true); navEl?.parentNode ? navEl.parentNode.insertBefore(imp, navEl) : document.body.appendChild(imp); }
      });
    }

    document.body.dataset.page = nextPage;
    if (pushState) history.pushState({ page: nextPage }, '', tgtFull);
    renderBottomNav(); applyStaticTranslations(AppState.lang === 'en');
    updateNewsTickerUI(); updateBalanceUI(); updateBotVerifyBannerUI(); updateTelegramBackButton(); applyTelegramSafeArea();
    targetUrl.hash ? setTimeout(() => document.querySelector(targetUrl.hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40) : window.scrollTo(0, 0);
    await bootCurrentPage(token);
  } catch (err) {
    if (token !== AppState.navToken) return;
    console.warn('Soft navigation fallback:', err);
    window.location.href = targetUrl.href;
  } finally {
    if (token === AppState.navToken) AppState.isNavigating = false;
  }
}

function setupGlobalSoftRouter() {
  if (document.body.dataset.softRouterBound === '1') return;
  document.body.dataset.softRouterBound = '1';
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target.closest('a[href]');
    if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
    const raw = link.getAttribute('href');
    if (!raw || /^(#|mailto:|tel:|javascript:)/i.test(raw)) return;
    try {
      const u = new URL(raw, window.location.href);
      if (u.origin === window.location.origin && getPageNameFromUrl(u)) { e.preventDefault(); navigateToPage(u.href, true); }
    } catch {}
  });
  window.addEventListener('popstate', () => {
    if (AppState.activeTaskDetailId) return closeTaskDetailView(false);
    if (document.body.dataset.page === 'profile' && AppState.activeWalletView) return closeWalletView(false);
    navigateToPage(window.location.href, false);
  });
  const syncOnReturn = () => {
    if (AppState.activeTaskDetailId && $(`submit-proof-btn-${AppState.activeTaskDetailId}`)) {
      const task = AppState.tasksMap[AppState.activeTaskDetailId];
      if (task) startTaskStayCountdown(task.id, getTaskStaySeconds(task.platform));
    }
    if (!AppState.activeTaskDetailId && !AppState.activeWalletView) {
      document.body.style.overflow = '';
    }
  };
  window.addEventListener('focus', syncOnReturn);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncOnReturn(); });
}

function applyTelegramSafeArea() {
  if (!tg) return;
  const cs = getComputedStyle(document.documentElement);
  const cssPx = v => parseFloat(cs.getPropertyValue(v)) || 0;
  const sysTop = Number(tg.safeAreaInset?.top || 0) || cssPx('--tg-safe-area-inset-top');
  const tgTop = Number(tg.contentSafeAreaInset?.top || 0) || cssPx('--tg-content-safe-area-inset-top');
  let top = sysTop + tgTop;
  if (tg.isFullscreen && top < 48) top = /ios|iphone|ipad/i.test(tg.platform || '') ? 88 : 56;
  const sysBot = Number(tg.safeAreaInset?.bottom || 0) || cssPx('--tg-safe-area-inset-bottom');
  const tgBot = Number(tg.contentSafeAreaInset?.bottom || 0) || cssPx('--tg-content-safe-area-inset-bottom');
  document.documentElement.style.setProperty('--tg-safe-top', `${Math.round(top)}px`);
  document.documentElement.style.setProperty('--tg-safe-bottom', `${Math.round(sysBot + tgBot)}px`);
}

function updateTelegramBackButton() {
  if (!tg?.BackButton) return;
  (document.body.dataset.page !== 'home' || AppState.activeTaskDetailId || AppState.activeWalletView) ? tg.BackButton.show() : tg.BackButton.hide();
}

function refreshActivePageUI() {
  const page = document.body.dataset.page;
  if (page === 'home') {
    enhanceHomeCategoriesUI(); syncReferralUI();
    if (AppState.user) { paintHomeUserHeader(); renderHomeAdsShortcut(); }
    renderHomeRecentTasks();
  } else if (page === 'tasks') {
    const activePlat = document.querySelector('.filter-btn.active')?.dataset.platform || 'all';
    enhanceTasksFilterUI(activePlat); syncTasksToolbarLabels();
    if (!AppState.inFlight.has('monetag_ad_watch') && !AppState.inFlight.has('adsgram_ad_watch')) renderAdsGramSection();
    const q = $('task-search-input')?.value.trim().toLowerCase() || '';
    if (AppState.activeTasks.length || AppState.hasFetchedTasks) paintFilteredTasks($('tasks-container'), activePlat, q);
    if ($('tab-my-submissions')?.style.display === 'block') paintMySubmissionsList();
  } else if (page === 'create') {
    syncCreatePageLabels();
    const rIn = $('task-reward'), qIn = $('task-quantity'), cEl = $('total-cost');
    if (rIn && qIn && cEl) cEl.textContent = moneyDual(Math.max(0, (parseFloat(rIn.value) || 0) * (parseInt(qIn.value, 10) || 0)));
    if (AppState.user && AppState.authReady) renderMyTasks();
  } else if (page === 'profile') {
    syncProfileHeaderUI(); syncDepositMethodUI(); syncWithdrawMethodUI(); paintWalletLists();
    updateUsdtPreview('dep'); updateUsdtPreview('wd');
  } else if (page === 'admin' && typeof window.refreshAdminPageUI === 'function') {
    window.refreshAdminPageUI();
  }

  if (AppState.activeTaskDetailId) {
    if ($(`proof-list-${AppState.activeTaskDetailId}`)) {
      if ($('tdv-back-btn')) $('tdv-back-btn').textContent = t('close_btn');
      if ($('tdv-header-title')) $('tdv-header-title').textContent = t('task_detail_title');
      updateBalanceUI();
    } else openTaskDetailView(AppState.activeTaskDetailId);
  }
}

// ৭. নেটওয়ার্ক, ইমেজ কম্প্রেশন ও টেলিগ্রাম অথ
async function apiCall(path, body = {}, timeoutMs = 12000) {
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': tg?.initData || '' },
      body: JSON.stringify(body), signal: ctrl.signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const err = new Error(data.error || 'Server error'); err.status = res.status; throw err; }
    return data;
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Server timeout, please try again.');
    throw err;
  } finally { clearTimeout(timer); }
}

async function compressImage(file) {
  if (!file || !file.type?.startsWith('image/')) throw new Error('JPG/PNG/WebP image only');
  if (file.size < 2048) throw new Error('Image too small! Upload a valid screenshot.');
  if (file.size > 15 * 1024 * 1024) throw new Error('Image must be under 15MB.');

  const drawScaled = (src, w0, h0) => {
    if (w0 < 120 || h0 < 120) throw new Error('Invalid/tiny screenshot rejected!');
    const w = w0 > 540 ? 540 : w0, h = w0 > 540 ? Math.round((h0 * 540) / w0) : h0;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    try {
      const ctx = c.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(src, 0, 0, w, h);
      let d = c.toDataURL('image/jpeg', 0.45);
      return d.length > 220000 ? c.toDataURL('image/jpeg', 0.30) : d;
    } finally { c.width = c.height = 0; }
  };

  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { resizeWidth: 540, resizeQuality: 'medium' }).catch(() => createImageBitmap(file));
      try {
        const dataUrl = drawScaled(bmp, bmp.width, bmp.height);
        return { dataUrl, hash: await computeSha256(dataUrl) };
      } finally { bmp.close?.(); }
    } catch (e) { if (e?.message?.includes('tiny screenshot')) throw e; }
  }

  return new Promise((resolve, reject) => {
    const objUrl = URL.createObjectURL(file), img = new Image();
    img.onload = async () => {
      try { const dataUrl = drawScaled(img, img.width, img.height); resolve({ dataUrl, hash: await computeSha256(dataUrl) }); }
      catch (err) { reject(err); } finally { URL.revokeObjectURL(objUrl); }
    };
    img.onerror = () => { URL.revokeObjectURL(objUrl); reject(new Error('Could not read image')); };
    img.src = objUrl;
  });
}

function showTelegramOnlyScreen() {
  hideAppLoader(true);
  const botHandle = cleanTgHandle(typeof BOT_USERNAME !== 'undefined' ? BOT_USERNAME : '');
  const botLink = botHandle && botHandle !== 'YourBotUsername' ? `https://t.me/${botHandle}?start=open` : 'https://telegram.org';
  document.body.innerHTML = `<div class="tg-only-wrap"><div class="card tg-only-card"><div class="tg-only-icon">${getPlatformLogoSvg('telegram', 48)}</div><h2 class="animated-gradient-text">${t('tg_only_title')}</h2><p class="small-desc">${t('tg_only_desc')}</p><a href="${escapeHtml(botLink)}" class="btn">${t('tg_only_btn')}</a></div></div>`;
}

// ৮. বট /start ভেরিফিকেশন
const isBotVerified = () => !AppState.settings.requireBotStart || !AppState.user || AppState.user?.botStarted === true;

function updateBotVerifyBannerUI() {
  setElVisible($('bot-verify-banner'), !isBotVerified(), 'flex');
  const badge = $('profile-bot-status');
  if (badge) {
    badge.innerHTML = isBotVerified()
      ? `<span class="status-pill status-approved">${t('bot_verified_badge')}</span>`
      : `<button type="button" class="status-pill status-rejected btn-inline-badge" onclick="openBotVerifyModal()">${t('bot_unverified_badge')}</button>`;
  }
}

window.openBotVerifyModal = () => { const m = $('bot-verify-modal'); m ? (m.style.display = 'flex') : showToast(t('bot_need_start'), true); };
window.closeBotVerifyModal = () => { const m = $('bot-verify-modal'); if (m) m.style.display = 'none'; };

window.verifyViaWriteAccess = function() {
  if (!AppState.user?.id) return showToast(t('connecting'), true);
  if (typeof tg?.requestWriteAccess !== 'function') return openBotChatStart();
  try {
    tg.requestWriteAccess(async allowed => {
      if (!allowed) return showToast(t('bot_no_perm'), true);
      try {
        await apiCall('/api/verify-bot', { via: 'write_access' });
        AppState.user.botStarted = true; updateBotVerifyBannerUI(); closeBotVerifyModal(); showToast(t('bot_verified_ok'));
      } catch {
        const snap = await withTimeout(rtdb.ref(`users/${AppState.user.id}/botStarted`).once('value'), 6000);
        if (snap.val() === true) { AppState.user.botStarted = true; updateBotVerifyBannerUI(); closeBotVerifyModal(); showToast(t('bot_verified_ok')); }
        else showToast(t('bot_recheck_tip'));
      }
    });
  } catch { openBotChatStart(); }
};

window.openBotChatStart = function() {
  const botHandle = cleanTgHandle(typeof BOT_USERNAME !== 'undefined' ? BOT_USERNAME : '');
  if (!botHandle || botHandle === 'YourBotUsername') return showToast(t('bot_username_missing'), true);
  openExternalLink(`https://t.me/${botHandle}?start=verify_${AppState.user?.id || tg?.initDataUnsafe?.user?.id || ''}`);
};

window.recheckBotStartedStatus = async function(btn) {
  if (!AppState.user?.id) return showToast(t('connecting'), true);
  if (btn) btn.disabled = true;
  try {
    AppState.user.botStarted = (await withTimeout(rtdb.ref(`users/${AppState.user.id}/botStarted`).once('value'), 6000)).val() === true;
    if (isBotVerified()) { updateBotVerifyBannerUI(); closeBotVerifyModal(); showToast(t('bot_verified_ok')); }
    else showToast(t('bot_not_found'), true);
  } catch (err) {
    showToast(err.message || t('net_error'), true);
  } finally { if (btn) btn.disabled = false; }
};

async function ensureBotVerified() {
  if (!AppState.user?.id) { showToast(t('connecting'), true); return false; }
  if (isBotVerified()) return true;
  try {
    if ((await withTimeout(rtdb.ref(`users/${AppState.user.id}/botStarted`).once('value'), 5000)).val() === true) {
      AppState.user.botStarted = true; updateBotVerifyBannerUI(); return true;
    }
  } catch {}
  haptic('error'); openBotVerifyModal(); return false;
}

// ৯. Ads Engine (Monetag + AdsGram)
function getAdStats(field) {
  const today = getTodayKey(), d = AppState.user?.[field] || {};
  return d.date === today ? { date: today, count: Number(d.count) || 0, lastAt: Number(d.lastAt) || 0 } : { date: today, count: 0, lastAt: 0 };
}
const getMonetagTodayStats = () => getAdStats('monetagToday');
const getAdsTodayStats = () => getAdStats('adsToday');

function loadMonetagSdk(zoneId, sdkUrl = 'https://libtl.com/sdk.js') {
  const cleanZone = String(zoneId || '').trim().replace(/[^0-9A-Za-z_-]/g, '');
  if (!cleanZone) return Promise.reject(new Error('Monetag Zone ID missing!'));
  const fnName = `show_${cleanZone}`;
  if (typeof window[fnName] === 'function') return Promise.resolve(window[fnName]);
  if (AppState.sdkPromises[cleanZone]) return AppState.sdkPromises[cleanZone];

  return (AppState.sdkPromises[cleanZone] = new Promise((resolve, reject) => {
    if (document.querySelector(`script[data-zone="${cleanZone}"]`) && typeof window[fnName] === 'function') return resolve(window[fnName]);
    const s = document.createElement('script');
    s.src = normalizeUrl(sdkUrl || 'https://libtl.com/sdk.js') || 'https://libtl.com/sdk.js'; s.async = true;
    s.dataset.zone = cleanZone; s.dataset.sdk = fnName;
    const timer = setTimeout(() => { delete AppState.sdkPromises[cleanZone]; reject(new Error('Monetag SDK timeout.')); }, 9000);
    s.onload = () => { clearTimeout(timer); typeof window[fnName] === 'function' ? resolve(window[fnName]) : (delete AppState.sdkPromises[cleanZone], reject(new Error('Monetag SDK unavailable.'))); };
    s.onerror = () => { clearTimeout(timer); delete AppState.sdkPromises[cleanZone]; reject(new Error('Monetag SDK load failed.')); };
    document.head.appendChild(s);
  }));
}

async function ensureAdsgramReady(timeoutMs = 5000) {
  if (window.Adsgram) return window.Adsgram;
  if (!document.querySelector('script[src*="sad.adsgram.ai"]')) {
    const s = document.createElement('script'); s.src = 'https://sad.adsgram.ai/js/sad.min.js'; s.async = true; document.head.appendChild(s);
  }
  const start = Date.now();
  while (!window.Adsgram && Date.now() - start < timeoutMs) await new Promise(r => setTimeout(r, 180));
  return window.Adsgram || null;
}

function getAdsgramController(blockId) {
  if (!window.Adsgram || !blockId) return null;
  const debugFlag = Boolean(AppState.settings.adsgramDebug), key = `${blockId}_${debugFlag}`;
  if (AppState.adsgramController && AppState.adsgramInitKey === key) return AppState.adsgramController;
  AppState.adsgramInitKey = key;
  return (AppState.adsgramController = window.Adsgram.init({ blockId: String(blockId).trim(), debug: debugFlag }));
}

function startAdCooldownTimer(timerKey, btnId, waitSec, readyText) {
  clearInterval(AppState.timers[timerKey]);
  if (waitSec <= 0) return;
  let sec = waitSec;
  AppState.timers[timerKey] = setInterval(() => {
    const btn = $(btnId); if (!btn) return clearInterval(AppState.timers[timerKey]);
    if (--sec <= 0) { clearInterval(AppState.timers[timerKey]); btn.disabled = false; btn.textContent = readyText; }
    else { btn.disabled = true; btn.textContent = t('ad_wait', { sec }); }
  }, 1000);
}

function renderAdsGramSection() {
  const container = $('adsgram-section'); if (!container) return;
  const s = AppState.settings;
  const mZone = String(s.monetagZoneId || '').trim(), mRew = round2(s.monetagRewardAmount ?? 0.5), mLim = Math.max(1, parseInt(s.monetagDailyLimit, 10) || 20), mCd = Math.max(0, parseInt(s.monetagCooldownSec, 10) || 30);
  const mSt = getMonetagTodayStats(), mRem = Math.max(0, mLim - mSt.count), mWait = Math.max(0, mCd - Math.floor((Date.now() - mSt.lastAt) / 1000));

  let html = `
    <div class="task-card pro-task-card monetag-featured-card reveal-card">
      <div class="pro-card-top"><span class="platform-badge-wrap badge-monetag">${getPlatformLogoSvg('monetag', 15)}<span>${t('monetag_title')}</span></span><span class="reward-pill-soft">${money(mRew)} ${t('ad_per')}</span></div>
      <div class="pro-card-title">${t('monetag_desc')}</div>
      <div class="task-chips-row"><span class="soft-chip chip-time">${t('ad_today', { count: mSt.count, limit: mLim })}</span><span class="soft-chip chip-highpay">${t('ad_left', { rem: mRem })}</span></div>
      <div class="pro-ad-action">${mZone
        ? `<button type="button" class="btn btn-monetag btn-sm" id="btn-watch-monetag" ${mRem <= 0 || mWait > 0 ? 'disabled' : ''} onclick="watchMonetagAd(this)">${mRem <= 0 ? t('ad_limit_end') : mWait > 0 ? t('ad_wait', { sec: mWait }) : t('monetag_btn', { amt: money(mRew) })}</button>`
        : `<div class="small-desc text-warning-bold">${t('monetag_no_zone')}</div>`}</div>
    </div>`;

  const agId = String(s.adsgramRewardedBlockId || '').trim(), agTaskId = String(s.adsgramTaskBlockId || '').trim();
  const agRew = round2(s.adsgramRewardAmount || 0), agLim = Math.max(1, parseInt(s.adsgramDailyLimit, 10) || 20), agCd = Math.max(0, parseInt(s.adsgramCooldownSec, 10) || 0);
  const agSt = getAdsTodayStats(), agRem = Math.max(0, agLim - agSt.count), agWait = Math.max(0, agCd - Math.floor((Date.now() - agSt.lastAt) / 1000));

  if (agId) {
    html += `
      <div class="task-card pro-task-card ads-featured-card reveal-card">
        <div class="pro-card-top"><span class="platform-badge-wrap badge-adsgram">${getPlatformLogoSvg('adsgram', 15)}<span>${t('adsgram_title')}</span></span><span class="reward-pill-soft">${money(agRew)} ${t('ad_per')}</span></div>
        <div class="pro-card-title">${t('adsgram_desc')}</div>
        <div class="task-chips-row"><span class="soft-chip chip-photo">${t('ad_today', { count: agSt.count, limit: agLim })}</span><span class="soft-chip chip-highpay">${t('ad_left', { rem: agRem })}</span></div>
        <div class="pro-ad-action"><button type="button" class="btn btn-adsgram btn-sm" id="btn-watch-adsgram" ${agRem <= 0 || agWait > 0 ? 'disabled' : ''} onclick="watchAdsgramRewarded(this)">${agRem <= 0 ? t('ad_limit_end') : agWait > 0 ? t('ad_wait', { sec: agWait }) : t('adsgram_btn', { amt: money(agRew) })}</button></div>
      </div>`;
  }

  if (agTaskId) {
    ensureAdsgramReady(4000).catch(() => {});
    const taskRew = round2(s.adsgramTaskReward || 0);
    html += `
      <div class="task-card pro-task-card reveal-card">
        <div class="pro-card-top"><span class="platform-badge-wrap badge-telegram">${getPlatformLogoSvg('telegram', 15)}<span>${t('adsgram_task_title')}</span></span>${taskRew > 0 ? `<span class="reward-pill-soft">+${money(taskRew)}</span>` : ''}</div>
        <div class="small-desc pro-ad-sub">${t('adsgram_task_desc')}</div>
        <adsgram-task id="adsgram-task-widget" data-block-id="${escapeHtml(agTaskId)}" ${s.adsgramDebug ? 'data-debug="true"' : ''} class="adsgram-task-widget">
          <p slot="reward" class="ag-reward">${taskRew > 0 ? money(taskRew) : t('adsgram_task_reward_lbl')}</p>
          <div slot="button" class="ag-btn">${t('adsgram_task_start')}</div>
          <div slot="claim" class="ag-btn ag-btn-claim">${t('adsgram_task_claim')}</div>
          <div slot="done" class="ag-btn ag-btn-done">${t('adsgram_task_done')}</div>
        </adsgram-task>
      </div>`;
  }

  container.innerHTML = html;
  if (mZone && mRem > 0) startAdCooldownTimer('monetagCooldown', 'btn-watch-monetag', mWait, t('monetag_btn', { amt: money(mRew) }));
  if (agId && agRem > 0) startAdCooldownTimer('adCooldown', 'btn-watch-adsgram', agWait, t('adsgram_btn', { amt: money(agRew) }));

  const taskWidget = $('adsgram-task-widget');
  if (taskWidget) {
    taskWidget.addEventListener('reward', () => showToast(t('adsgram_task_ok')));
    taskWidget.addEventListener('onBannerNotFound', () => { taskWidget.innerHTML = `<div class="small-desc">${t('adsgram_no_banner')}</div>`; });
  }
}

async function pollAdCredit(field, prevCount, tries = 2, delay = 550) {
  for (let i = 0; i < tries; i++) {
    await new Promise(r => setTimeout(r, delay));
    try {
      const latest = (await withTimeout(rtdb.ref(`users/${AppState.user.id}/${field}`).once('value'), 4000)).val();
      if (latest && latest.date === getTodayKey() && Number(latest.count) > prevCount) {
        AppState.user[field] = latest;
        return true;
      }
    } catch {}
  }
  return false;
}

window.watchMonetagAd = async function(btn) {
  if (!(await ensureBotVerified()) || AppState.inFlight.has('monetag_ad_watch')) return;
  const s = AppState.settings, zoneId = String(s.monetagZoneId || '').trim(), rewardAmt = round2(s.monetagRewardAmount ?? 0.5);
  const dailyLimit = Math.max(1, parseInt(s.monetagDailyLimit, 10) || 20), cooldownSec = Math.max(0, parseInt(s.monetagCooldownSec, 10) || 30);
  if (!zoneId) return showToast(t('monetag_no_zone'), true);

  const prev = getMonetagTodayStats(), elapsed = Math.floor((Date.now() - prev.lastAt) / 1000);
  if (prev.count >= dailyLimit) return showToast(t('ad_limit_end'), true);
  if (elapsed < cooldownSec) return showToast(t('ad_wait_more', { sec: cooldownSec - elapsed }), true);

  AppState.inFlight.add('monetag_ad_watch');
  if (btn) { btn.disabled = true; btn.textContent = t('ad_loading'); }
  try {
    const showFn = await loadMonetagSdk(zoneId, String(s.monetagSdkUrl || 'https://libtl.com/sdk.js').trim());
    await withTimeout(Promise.resolve(showFn()), 45000, 'Ad timed out');
    if (btn) btn.textContent = t('ad_verifying');
    let credited = await pollAdCredit('monetagToday', prev.count, 2, 550);
    if (!credited) {
      try {
        const res = await apiCall('/api/ads/monetag-reward', { zoneId });
        if (res?.monetagToday) AppState.user.monetagToday = res.monetagToday;
        if (typeof res?.balance === 'number') { AppState.user.balance = round2(res.balance); updateBalanceUI(); }
        credited = true;
      } catch (e) { showToast(e.message || t('ad_none'), true); }
    }
    if (credited) showToast(t('ad_won', { amt: money(rewardAmt) }));
  } catch (err) { console.warn('Monetag ad error:', err); showToast(t('ad_none'), true); }
  finally { AppState.inFlight.delete('monetag_ad_watch'); renderAdsGramSection(); }
};

window.watchAdsgramRewarded = async function(btn) {
  if (!(await ensureBotVerified()) || AppState.inFlight.has('adsgram_ad_watch')) return;
  const s = AppState.settings, blockId = String(s.adsgramRewardedBlockId || '').trim(), rewardAmt = round2(s.adsgramRewardAmount || 0);
  const dailyLimit = Math.max(1, parseInt(s.adsgramDailyLimit, 10) || 20), cooldownSec = Math.max(0, parseInt(s.adsgramCooldownSec, 10) || 0);
  if (!blockId) return showToast('AdsGram Block ID missing!', true);

  const prev = getAdsTodayStats(), elapsed = Math.floor((Date.now() - prev.lastAt) / 1000);
  if (prev.count >= dailyLimit) return showToast(t('ad_limit_end'), true);
  if (elapsed < cooldownSec) return showToast(t('ad_wait_more', { sec: cooldownSec - elapsed }), true);

  AppState.inFlight.add('adsgram_ad_watch');
  if (btn) { btn.disabled = true; btn.textContent = t('ad_loading'); }
  try {
    await ensureAdsgramReady(4500);
    const controller = getAdsgramController(blockId);
    if (!controller) return showToast(t('adsgram_no_sdk'), true);
    await withTimeout(controller.show(), 45000, 'Ad timed out');
    if (btn) btn.textContent = t('ad_verifying');
    const credited = await pollAdCredit('adsToday', prev.count, 4, 700);
    if (credited) showToast(t('ad_won', { amt: money(rewardAmt) }));
    else showToast(s.adsgramDebug ? t('adsgram_debug_tip') : t('adsgram_queued'));
  } catch (err) { console.warn('AdsGram error:', err); showToast(t('ad_none'), true); }
  finally { AppState.inFlight.delete('adsgram_ad_watch'); renderAdsGramSection(); }
};

// ১০. টাস্ক কার্ড ও ডিটেইল ড্রয়ার
function isTaskActionableForWorker(task, mySubsMap = {}) {
  const mySub = mySubsMap[task.id];
  if (task.creatorId === AppState.user?.id || mySub?.status === 'pending' || mySub?.status === 'approved') return false;
  return mySub?.status === 'rejected' || ((Number(task.approvedCount) || 0) + (Number(task.pendingCount) || 0) < (Number(task.quantity) || 0));
}

function getSortedTasks(tasks, sortMode = 'newest', mySubsMap = {}) {
  return [...tasks].sort((a, b) => {
    const rDiff = (mySubsMap[b.id]?.status === 'rejected' ? 1 : 0) - (mySubsMap[a.id]?.status === 'rejected' ? 1 : 0);
    if (rDiff) return rDiff;
    if (sortMode === 'highest') { const d = (Number(b.reward) || 0) - (Number(a.reward) || 0); if (d) return d; }
    else if (sortMode === 'ending') { const d = Math.max(0, (a.quantity || 0) - (a.approvedCount || 0)) - Math.max(0, (b.quantity || 0) - (b.approvedCount || 0)); if (d) return d; }
    else { const oDiff = (b.creatorId === 'admin' ? 1 : 0) - (a.creatorId === 'admin' ? 1 : 0); if (oDiff) return oDiff; }
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
}

function buildCompactTaskCardHtml(tItem, mySubsMap = {}, idx = 0) {
  const approved = Number(tItem.approvedCount) || 0, qty = Math.max(1, Number(tItem.quantity) || 1), rem = Math.max(0, qty - approved);
  const pct = Math.min(100, Math.round((approved / qty) * 100)), mySub = mySubsMap[tItem.id];
  const isMine = tItem.creatorId === AppState.user?.id, isOfficial = tItem.creatorId === 'admin', isRejected = mySub?.status === 'rejected';
  const safeId = escapeHtml(tItem.id), staySec = getTaskStaySeconds(tItem.platform), minImages = Math.max(1, Number(tItem.minImages) || 1);
  const isHighPay = round2(tItem.reward) >= Math.max(5, round2(getMinTaskRewardLimit() * 3));

  let statusChip = `<span class="compact-cta">${t('task_do_cta')}</span>`;
  if (isMine) statusChip = `<span class="compact-status-tag">${t('task_yours')}</span>`;
  else if (mySub?.status === 'pending') statusChip = `<span class="status-pill status-pending">${t('task_review')}</span>`;
  else if (mySub?.status === 'approved') statusChip = `<span class="status-pill status-approved">${t('task_done')}</span>`;
  else if (isRejected) statusChip = `<span class="status-pill status-rejected">${t('task_redo')}</span>`;

  return `
    <article class="task-card task-card-compact pro-task-card system-task-card reveal-card ${isRejected ? 'task-card-rejected' : isOfficial ? 'task-card-official' : ''}" style="--stagger:${Math.min(idx, 8)}" data-action="open-task-detail" data-task-id="${safeId}" role="button" tabindex="0">
      <div class="compact-top pro-card-top">${renderPlatformBadgeHtml(tItem.platform, tItem.action)}<span class="reward-pill-soft">${money(tItem.reward)}</span></div>
      <h3 class="compact-title pro-card-title">${escapeHtml(tItem.title)}</h3>
      <div class="compact-bottom pro-card-footer">
        <div class="task-chips-row">
          ${isOfficial ? '<span class="soft-chip chip-official">PRO</span>' : ''}${isHighPay ? '<span class="soft-chip chip-highpay">TOP</span>' : ''}
          <span class="soft-chip chip-time">${staySec}s</span><span class="soft-chip chip-photo">${minImages} IMG</span>
          ${rem <= 3 ? `<span class="soft-chip chip-urgent">${t('task_left_short', { n: rem })}</span>` : `<span class="soft-chip chip-slots">${approved}/${qty}</span>`}
        </div>
        ${statusChip}
      </div>
      <div class="progress-bar compact-progress"><div class="progress-fill" style="width:${pct}%"></div></div>
    </article>`;
}

function ensureTaskDetailView() {
  let el = $('view-task-detail'); if (el) return el;
  el = document.createElement('div'); el.id = 'view-task-detail'; el.className = 'task-modal-sheet';
  el.innerHTML = `<div class="task-modal-box"><div class="pro-sheet-handle"></div><div class="fsv-header"><button type="button" class="fsv-back-btn" id="tdv-back-btn">${t('close_btn')}</button><div class="fsv-title" id="tdv-header-title">${t('task_detail_title')}</div><div class="balance-pill js-balance">${money(AppState.user?.balance || 0)}</div></div><div class="fsv-body" id="tdv-body"></div></div>`;
  document.body.appendChild(el);
  el.addEventListener('click', async e => {
    if (e.target === el) return closeTaskDetailView();
    const imgEl = e.target.closest('.proof-preview'); if (imgEl?.src) return zoomProof(imgEl.src);
    const btn = e.target.closest('[data-action]'); if (!btn) return;
    const { action, taskId, minProofs, minImages } = btn.dataset;
    if (action === 'open-work') await openWorkArea(taskId);
    else if (action === 'report-task') await reportTask(taskId);
    else if (action === 'reopen-link') reopenTaskLink(taskId);
    else if (action === 'add-proof') addProofSlot(taskId, +minProofs, +minImages);
    else if (action === 'remove-proof') removeProofSlot(btn, taskId, +minProofs, +minImages);
    else if (action === 'submit-proof') await submitTaskProof(taskId, +minProofs, +minImages);
  });
  el.querySelector('#tdv-back-btn').addEventListener('click', () => closeTaskDetailView());
  el.addEventListener('change', e => { if (e.target.classList.contains('js-proof-file')) previewProofFile(e.target); });
  return el;
}

window.openTaskDetailView = async function(taskId) {
  let task = AppState.tasksMap[taskId];
  if (!task && AppState.authReady) {
    try { const s = await withTimeout(rtdb.ref(`tasks/${taskId}`).once('value'), 6000); if (s.exists()) task = AppState.tasksMap[taskId] = s.val(); } catch {}
  }
  if (!task) return showToast(t('task_not_found'), true);

  haptic('light'); clearInterval(AppState.timers.taskStay);
  const viewEl = ensureTaskDetailView();
  $('tdv-back-btn').textContent = t('close_btn'); $('tdv-header-title').textContent = t('task_detail_title');

  const approved = task.approvedCount || 0, minProofs = Math.max(2, task.minProofs || 2), minImages = Math.min(minProofs, Math.max(1, task.minImages || 1));
  const pct = Math.min(100, Math.round((approved / Math.max(1, task.quantity)) * 100)), mySub = AppState.mySubs[task.id];
  const isMine = task.creatorId === AppState.user?.id, safeId = escapeHtml(task.id), staySec = getTaskStaySeconds(task.platform);
  const { rulesText, proofNoteText, isCustomRule } = parseTaskRulesAndNote(task);

  let actionArea = `<button type="button" class="btn" data-action="open-work" data-task-id="${safeId}">${t('task_open_btn', { amt: moneyDual(task.reward) })}</button>`;
  if (isMine) actionArea = `<button type="button" class="btn" disabled>${t('task_mine_disabled')}</button>`;
  else if (mySub?.status === 'pending') actionArea = `<button type="button" class="btn" disabled>${t('task_pending_disabled')}</button>`;
  else if (mySub?.status === 'approved') actionArea = `<button type="button" class="btn btn-success" disabled>${t('task_approved_disabled', { amt: moneyDual(task.reward) })}</button>`;
  else if (mySub?.status === 'rejected') {
    actionArea = `<div class="small-desc text-danger-bold">${t('task_rejected_msg', { reason: mySub.rejectReason ? ` (${escapeHtml(mySub.rejectReason)})` : '' })}</div><button type="button" class="btn" data-action="open-work" data-task-id="${safeId}">${t('task_reopen_btn')}</button>`;
  }

  $('tdv-body').innerHTML = `
    <section class="card hero-card pro-task-detail-hero system-task-card">
      <div class="task-header">${renderPlatformBadgeHtml(task.platform, task.action)}<div class="tdv-reward-row"><span class="reward-pill-soft">${money(task.reward)}</span>${!isMine ? `<button type="button" class="report-mini-btn" title="Report" data-action="report-task" data-task-id="${safeId}">⚑</button>` : ''}</div></div>
      <h2 class="task-title tdv-main-title">${escapeHtml(task.title)}</h2>
      <div class="task-chips-row"><span class="usdt-sub-pill">${getPlatformLogoSvg('usdt', 13)} ${t('task_earn', { amt: moneyDual(task.reward) })}</span><span class="soft-chip chip-time">${t('task_sec', { sec: staySec })}</span><span class="soft-chip chip-photo">${t('task_img_req', { n: minImages })}</span></div>
      <div class="task-meta"><span>${t('task_completed_of', { a: approved, q: task.quantity })}</span><span class="text-urgent">${t('task_remaining_of', { r: Math.max(0, task.quantity - approved) })}</span></div>
      <div class="progress-bar compact-progress"><div class="progress-fill" style="width:${pct}%"></div></div>
    </section>
    <section class="card pro-step-card"><div class="section-title"><span class="step-badge step-1">${t('step1_title')}</span><span class="status-pill ${isCustomRule ? 'status-pending' : 'status-approved'}">${isCustomRule ? t('rule_custom') : t('rule_preset')}</span></div><div class="info-box">${escapeHtml(rulesText).replace(/\n/g, '<br>')}</div></section>
    <section class="card pro-step-card"><div class="section-title"><span class="step-badge step-2">${t('step2_title')}</span></div><div class="small-desc tdv-proof-note">${escapeHtml(proofNoteText)}</div><div class="proof-req-tag">${t('proof_req_tag', { mp: minProofs, mi: minImages })}</div><div class="security-notice-box">${t('sec_notice', { sec: staySec })}</div></section>
    <section class="card pro-step-card"><div class="section-title"><span class="step-badge step-3">${t('step3_title')}</span></div><div id="work-area-${safeId}">${actionArea}</div></section>`;

  AppState.activeTaskDetailId = task.id; viewEl.classList.add('active'); document.body.style.overflow = 'hidden';
  updateTelegramBackButton(); updateBalanceUI();
  const isOpened = AppState.openedTasks[task.id]?.opened || (() => { try { return sessionStorage.getItem(`opened_task_${task.id}`) === '1'; } catch { return false; } })();
  if (!isMine && (!mySub || mySub.status === 'rejected') && isOpened) renderProofSubmissionBox(task.id);
};

window.closeTaskDetailView = function(withHaptic = true) {
  if (withHaptic) haptic('light');
  clearInterval(AppState.timers.taskStay);
  $('view-task-detail')?.classList.remove('active');
  AppState.activeTaskDetailId = null;
  if (!AppState.activeWalletView) document.body.style.overflow = '';
  updateTelegramBackButton();
};

// ১১. হোম পেজ ও রেফার সিস্টেম
function syncReferralUI() {
  const s = AppState.settings, u = AppState.user || { id: tg?.initDataUnsafe?.user?.id || '' };
  if (document.body.dataset.page === 'home' && !$('referral-link')) {
    const anchor = $('home-ads-shortcut'), mainEl = document.querySelector('main.container');
    if (anchor || mainEl) {
      const sec = document.createElement('section'); sec.id = 'home-referral-card'; sec.className = 'card reveal-card';
      sec.innerHTML = `<div class="section-title"><span class="animated-gradient-text">${t('refer_title')}</span><span id="commission-rate-badge" class="status-pill status-approved">${s.referralCommission}%</span></div><p class="small-desc form-group">${t('refer_desc', { rate: s.referralCommission })}</p><div class="stepper-row"><input type="text" id="referral-link" class="form-control" readonly><button type="button" id="copy-ref-btn" class="btn btn-sm btn-auto">${t('copy_btn')}</button></div>`;
      anchor ? anchor.after(sec) : mainEl.appendChild(sec);
    }
  }
  const refInput = $('referral-link'), copyBtn = $('copy-ref-btn');
  if (refInput && u.id) refInput.value = `https://t.me/${cleanTgHandle(typeof BOT_USERNAME !== 'undefined' ? BOT_USERNAME : 'YourBotUsername')}?startapp=${u.id}`;
  if ($('commission-rate-badge')) $('commission-rate-badge').textContent = `${s.referralCommission}%`;
  if ($('commission-text')) $('commission-text').textContent = `${s.referralCommission}%`;
  if (copyBtn) {
    copyBtn.textContent = t('copy_btn');
    if (!copyBtn.dataset.boundCopy) {
      copyBtn.dataset.boundCopy = '1';
      copyBtn.addEventListener('click', () => { if ($('referral-link')?.value) copyTextValue($('referral-link').value, 'Referral Link'); });
    }
  }
}

function enhanceHomeCategoriesUI() {
  const grid = document.querySelector('.platform-grid-4'); if (!grid) return;
  const keys = Object.keys(PLATFORM_CONFIG), vis = AppState.filters.homeCatsExpanded ? keys : keys.slice(0, 7);
  grid.innerHTML = vis.map((k, i) => `<a href="tasks.html?platform=${encodeURIComponent(k)}" class="platform-chip ${i === 0 ? 'chip-featured' : ''}"><span class="platform-chip-icon">${getPlatformLogoSvg(k, 22)}</span><span>${escapeHtml(PLATFORM_CONFIG[k].name)}</span></a>`).join('')
    + (AppState.filters.homeCatsExpanded ? `<a href="tasks.html#adsgram" class="platform-chip"><span class="platform-chip-icon">${getPlatformLogoSvg('monetag', 22)}</span><span>${t('cat_ads')}</span></a>` : '')
    + `<a href="tasks.html?platform=all" class="platform-chip"><span class="platform-chip-icon">${getPlatformLogoSvg('all', 22)}</span><span>${t('cat_all')}</span></a>`;

  let btn = $('home-cat-expand-btn');
  if (!btn && grid.parentElement) {
    btn = document.createElement('button'); btn.type = 'button'; btn.id = 'home-cat-expand-btn'; btn.className = 'cat-expand-btn';
    btn.addEventListener('click', () => { haptic('light'); AppState.filters.homeCatsExpanded = !AppState.filters.homeCatsExpanded; enhanceHomeCategoriesUI(); });
    grid.parentElement.appendChild(btn);
  }
  if (btn) btn.textContent = AppState.filters.homeCatsExpanded ? t('cat_less') : t('cat_more', { n: keys.length - 7 });
}

function paintHomeUserHeader() {
  const u = AppState.user; if (!u) return;
  if ($('user-name')) $('user-name').textContent = u.name;
  if ($('user-username')) $('user-username').textContent = '@' + u.username;
  if ($('stat-done')) $('stat-done').textContent = u.tasksDone || 0;
  if ($('stat-created')) $('stat-created').textContent = u.tasksCreated || 0;
  if ($('stat-commission')) $('stat-commission').textContent = money(u.commissionEarned || 0);
  if ($('stat-active') && (AppState.activeTasks.length || AppState.hasFetchedTasks)) $('stat-active').textContent = AppState.activeTasks.length;
  renderAvatarSafe($('user-avatar'), u);
  syncReferralUI();
}

function renderHomeSupportBar() {
  const bar = $('support-channel-bar'), sup = cleanTgHandle(AppState.settings.supportUsername), ch = cleanTgHandle(AppState.settings.channelUsername);
  if (!bar) return;
  if (!sup && !ch) return setElVisible(bar, false);
  setElVisible(bar, true, 'grid'); bar.innerHTML = '';
  [[ch, t('support_channel')], [sup, t('support_admin')]].forEach(([h, lbl]) => {
    if (!h) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-outline btn-sm'; b.textContent = lbl;
    b.onclick = () => openExternalLink(`https://t.me/${h}`); bar.appendChild(b);
  });
}

function renderHomeAdsShortcut() {
  const el = $('home-ads-shortcut'); if (!el) return;
  const maxAd = Math.max(round2(AppState.settings.monetagRewardAmount ?? 0.5), round2(AppState.settings.adsgramRewardAmount ?? 0.5));
  el.innerHTML = `<div class="ads-shortcut-row"><div class="ads-shortcut-left"><div class="ads-shortcut-icon">${getPlatformLogoSvg('monetag', 22)}</div><div><div class="ads-shortcut-title animated-gradient-text">${t('home_ads_title')}</div><div class="small-desc">${t('home_ads_desc', { amt: moneyDual(maxAd) })}</div></div></div><a href="tasks.html#adsgram" class="btn btn-monetag btn-sm btn-auto">${t('home_ads_btn')}</a></div>`;
}

function renderHomeRecentTasks() {
  const listEl = $('recent-tasks-list'); if (!listEl) return;
  if (!AppState.activeTasks.length && !AppState.hasFetchedTasks) { listEl.innerHTML = renderSkeletonCards(2); return; }
  if (!AppState.activeTasks.length) { listEl.innerHTML = `<div class="card empty-state">${t('home_no_tasks')}</div>`; return; }
  const top = getSortedTasks(AppState.activeTasks.filter(x => isTaskActionableForWorker(x, AppState.mySubs)), 'newest', AppState.mySubs).slice(0, 5);
  listEl.innerHTML = top.length
    ? top.map((x, i) => buildCompactTaskCardHtml(x, AppState.mySubs, i)).join('')
    : `<div class="card empty-state"><div class="text-success-bold empty-msg">${t('home_all_done')}</div><a href="tasks.html" class="btn btn-outline btn-sm btn-auto">${t('home_see_all')}</a></div>`;
}

function initHomeShell() {
  paintHomeUserHeader(); enhanceHomeCategoriesUI(); renderHomeSupportBar(); renderHomeAdsShortcut(); syncReferralUI(); renderHomeRecentTasks();
  const listEl = $('recent-tasks-list');
  if (listEl && !listEl.dataset.boundClick) {
    listEl.dataset.boundClick = '1';
    listEl.addEventListener('click', e => { const c = e.target.closest('[data-action="open-task-detail"]'); if (c) openTaskDetailView(c.dataset.taskId); });
  }
}

// ১২. টাস্ক ব্রাউজার ও প্রুফ সাবমিশন
function enhanceTasksFilterUI(activePlatform = 'all') {
  const box = document.querySelector('.filter-scroll'); if (!box) return;
  const activeKey = PLATFORM_CONFIG[activePlatform] ? activePlatform : 'all';
  box.innerHTML = `<button type="button" class="filter-btn ${activeKey === 'all' ? 'active' : ''}" data-platform="all">${getPlatformLogoSvg('all', 14)}<span>${t('all_items')}</span></button>`
    + Object.keys(PLATFORM_CONFIG).map(k => `<button type="button" class="filter-btn ${activeKey === k ? 'active' : ''}" data-platform="${escapeHtml(k)}">${getPlatformLogoSvg(k, 14)}<span>${escapeHtml(PLATFORM_CONFIG[k].name)}</span></button>`).join('');
}

function syncTasksToolbarLabels() {
  const sortSel = $('task-sort-select'), hideBtn = $('btn-toggle-hide-done');
  if (sortSel) {
    sortSel.innerHTML = `<option value="newest">${t('sort_newest')}</option><option value="highest">${t('sort_highest')}</option><option value="ending">${t('sort_ending')}</option>`;
    sortSel.value = AppState.filters.sort;
  }
  if (hideBtn) {
    hideBtn.classList.toggle('is-showing-all', !AppState.filters.hideDone);
    hideBtn.textContent = AppState.filters.hideDone ? t('hide_done_on') : t('hide_done_off');
  }
}

function ensureTasksToolbar(onUpdate) {
  const container = $('tasks-container'); if (!container) return;
  if (!$('tasks-toolbar')) {
    const tb = document.createElement('div'); tb.id = 'tasks-toolbar'; tb.className = 'task-toolbar';
    tb.innerHTML = '<select id="task-sort-select" class="sort-select" aria-label="Sort tasks"></select><button type="button" id="btn-toggle-hide-done" class="hide-done-btn"></button>';
    container.parentNode.insertBefore(tb, container);
  }
  syncTasksToolbarLabels();
  const sortSel = $('task-sort-select'), hideBtn = $('btn-toggle-hide-done');
  if (sortSel && !sortSel.dataset.bound) {
    sortSel.dataset.bound = '1';
    sortSel.addEventListener('change', () => { haptic('light'); AppState.filters.sort = sortSel.value; AppState.filters.limit = TASKS_PAGE_SIZE; onUpdate(); });
  }
  if (hideBtn && !hideBtn.dataset.bound) {
    hideBtn.dataset.bound = '1';
    hideBtn.addEventListener('click', () => { haptic('light'); AppState.filters.hideDone = !AppState.filters.hideDone; AppState.filters.limit = TASKS_PAGE_SIZE; syncTasksToolbarLabels(); onUpdate(); });
  }
}

function initTasksShell() {
  const params = new URLSearchParams(window.location.search);
  let activePlatform = params.get('platform') || 'all', searchQuery = '';
  const deepTaskId = params.get('taskId');
  enhanceTasksFilterUI(activePlatform); renderAdsGramSection();

  const refreshTaskList = () => paintFilteredTasks($('tasks-container'), document.querySelector('.filter-btn.active')?.dataset.platform || activePlatform, $('task-search-input')?.value.trim().toLowerCase() || searchQuery);
  ensureTasksToolbar(refreshTaskList);

  const tabBtns = document.querySelectorAll('.tab-btn[data-tab]');
  tabBtns.forEach(btn => {
    if (btn.dataset.boundTab === '1') return;
    btn.dataset.boundTab = '1';
    btn.addEventListener('click', () => {
      haptic('light'); tabBtns.forEach(b => b.classList.remove('active')); btn.classList.add('active');
      const tab = btn.dataset.tab;
      setElVisible($('tab-available'), tab === 'available', 'block');
      setElVisible($('tab-my-submissions'), tab === 'my-submissions', 'block');
      if (tab === 'my-submissions') renderMySubmissions();
    });
  });

  const filterBox = document.querySelector('.filter-scroll');
  if (filterBox && !filterBox.dataset.boundClick) {
    filterBox.dataset.boundClick = '1';
    filterBox.addEventListener('click', e => {
      const btn = e.target.closest('.filter-btn'); if (!btn) return;
      haptic('light'); filterBox.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active')); btn.classList.add('active');
      activePlatform = btn.dataset.platform; AppState.filters.limit = TASKS_PAGE_SIZE;
      paintFilteredTasks($('tasks-container'), activePlatform, searchQuery);
    });
  }

  const searchInput = $('task-search-input');
  if (searchInput && !searchInput.dataset.boundInput) {
    searchInput.dataset.boundInput = '1';
    let st = null;
    searchInput.addEventListener('input', () => {
      clearTimeout(st);
      st = setTimeout(() => { searchQuery = searchInput.value.trim().toLowerCase(); AppState.filters.limit = TASKS_PAGE_SIZE; paintFilteredTasks($('tasks-container'), activePlatform, searchQuery); }, 90);
    });
  }

  const tasksContainer = $('tasks-container');
  if (tasksContainer && !tasksContainer.dataset.boundClick) {
    tasksContainer.dataset.boundClick = '1';
    tasksContainer.addEventListener('click', e => {
      if (e.target.closest('#btn-load-more-tasks')) { haptic('light'); AppState.filters.limit += TASKS_PAGE_SIZE; return refreshTaskList(); }
      if (e.target.closest('#btn-empty-show-all')) { haptic('light'); AppState.filters.hideDone = false; syncTasksToolbarLabels(); return refreshTaskList(); }
      if (e.target.closest('#btn-retry-tasks')) { haptic('light'); AppState.hasFetchedTasks = false; paintFilteredTasks($('tasks-container'), activePlatform, searchQuery); refreshTasksAndMySubs(AppState.navToken, true); return; }
      const card = e.target.closest('[data-action="open-task-detail"]');
      if (card) openTaskDetailView(card.dataset.taskId);
    });
  }

  if (AppState.activeTasks.length || AppState.hasFetchedTasks) paintFilteredTasks(tasksContainer, activePlatform, searchQuery);
  else if (tasksContainer) tasksContainer.innerHTML = renderSkeletonCards(3);
  if (deepTaskId) openTaskDetailView(deepTaskId);
}

function paintFilteredTasks(container, platform, searchQuery) {
  if (!container) return;
  let tasks = AppState.activeTasks;
  if (!tasks.length && !AppState.hasFetchedTasks) { container.innerHTML = renderSkeletonCards(3); return; }
  if (platform !== 'all') tasks = tasks.filter(x => x.platform === platform);
  if (searchQuery) tasks = tasks.filter(x => (x.title || '').toLowerCase().includes(searchQuery) || (x.action || '').toLowerCase().includes(searchQuery) || (PLATFORM_NAMES[x.platform] || x.platform || '').toLowerCase().includes(searchQuery));

  const totalMatchingAll = tasks.length;
  if (AppState.filters.hideDone) tasks = tasks.filter(x => isTaskActionableForWorker(x, AppState.mySubs));
  tasks = getSortedTasks(tasks, AppState.filters.sort, AppState.mySubs);

  if (!tasks.length) {
    container.innerHTML = (AppState.filters.hideDone && totalMatchingAll > 0)
      ? `<div class="card empty-state"><div class="empty-msg">${t('tasks_hidden_all', { n: totalMatchingAll })}</div><button type="button" id="btn-empty-show-all" class="btn btn-outline btn-sm btn-auto">${t('tasks_show_all_btn')}</button></div>`
      : `<div class="card empty-state">${t('tasks_none_cat')}</div>`;
    return;
  }

  const sliced = tasks.slice(0, AppState.filters.limit), rem = Math.max(0, tasks.length - sliced.length);
  container.innerHTML = sliced.map((x, i) => buildCompactTaskCardHtml(x, AppState.mySubs, i)).join('')
    + (rem > 0 ? `<button type="button" id="btn-load-more-tasks" class="btn btn-outline btn-sm load-more-btn">${t('load_more_tasks', { n: rem })}</button>` : '');
}

async function reportTask(taskId) {
  if (!AppState.tasksMap[taskId]) return;
  const reason = await showPrompt(t('report_prompt'), t('report_title'), t('report_ph'));
  if (reason === null) return;
  if (reason.length < 4) return showToast(t('report_min'), true);
  try { await apiCall('/api/tasks/report', { taskId, reason }); showToast(t('report_sent')); }
  catch (err) { showToast(err.message || 'Report error!', true); }
}

function paintMySubmissionsList() {
  const container = $('my-submissions-container'); if (!container) return;
  const all = Object.values(AppState.mySubs || {}).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  if (!all.length) { container.innerHTML = `<div class="card empty-state">${t('sub_none')}</div>`; return; }

  const f = AppState.filters.mySubs, counts = { all: all.length, pending: 0, approved: 0, rejected: 0 };
  all.forEach(s => { if (counts[s.status] !== undefined) counts[s.status]++; });

  const filterBar = `<div class="sub-filter-bar" id="sub-filter-bar">${['all', 'pending', 'approved', 'rejected'].map(k => `<button type="button" class="sub-filter-btn ${f === k ? 'active' : ''}" data-sub-filter="${k}">${t('sub_' + k, { n: counts[k] })}</button>`).join('')}</div>`;
  const filtered = f === 'all' ? all : all.filter(s => s.status === f), locale = AppState.lang === 'en' ? 'en-US' : 'bn-BD';

  container.innerHTML = filterBar + (filtered.length
    ? filtered.map((s, idx) => `<div class="task-card task-card-compact pro-task-card system-task-card reveal-card ${s.status === 'rejected' ? 'task-card-rejected' : ''}" style="--stagger:${Math.min(idx, 8)}"><div class="compact-top pro-card-top">${renderPlatformBadgeHtml(s.platform || 'website')}${statusPill(s.status)}</div><div class="compact-title pro-card-title">${escapeHtml(s.taskTitle || '')}</div>${s.status === 'rejected' && s.rejectReason ? `<div class="small-desc text-danger-bold">${t('sub_reason', { r: escapeHtml(s.rejectReason) })}</div>` : ''}<div class="compact-bottom pro-card-footer"><span class="reward-pill-soft">${money(s.reward || 0)}</span><span class="compact-meta">${s.updatedAt ? new Date(s.updatedAt).toLocaleString(locale) : ''}</span></div></div>`).join('')
    : `<div class="card empty-state">${t('sub_none_filter')}</div>`);

  if (!container.dataset.boundSubFilter) {
    container.dataset.boundSubFilter = '1';
    container.addEventListener('click', e => {
      const btn = e.target.closest('[data-sub-filter]'); if (!btn) return;
      haptic('light'); AppState.filters.mySubs = btn.dataset.subFilter; paintMySubmissionsList();
    });
  }
}

async function renderMySubmissions() {
  const container = $('my-submissions-container'); if (!container) return;
  Object.keys(AppState.mySubs || {}).length ? paintMySubmissionsList() : (container.innerHTML = renderSkeletonCards(3));
  if (!AppState.user?.id || !AppState.authReady) return;
  try {
    AppState.mySubs = (await withTimeout(rtdb.ref(`userSubmissions/${AppState.user.id}`).once('value'), 8000)).val() || {};
    saveMySubsCache(); paintMySubmissionsList();
  } catch (err) { console.warn('MySubmissions fetch error:', err); paintMySubmissionsList(); }
}

const getOpenedTaskTimestamp = taskId => {
  const mem = AppState.openedTasks[taskId]?.openedAt;
  if (mem) return mem;
  try { return Number(sessionStorage.getItem(`opened_task_at_${taskId}`) || 0); } catch { return 0; }
};

function startTaskStayCountdown(taskId, staySec) {
  clearInterval(AppState.timers.taskStay);
  const submitBtn = $(`submit-proof-btn-${taskId}`), timerNote = $(`stay-timer-note-${taskId}`), barFill = $(`stay-progress-fill-${taskId}`);
  if (!submitBtn) return;

  const tick = () => {
    const openedAt = getOpenedTaskTimestamp(taskId);
    const elapsed = openedAt > 0 ? Math.floor((Date.now() - openedAt) / 1000) : staySec;
    const left = Math.max(0, staySec - elapsed);
    if (barFill) barFill.style.width = `${Math.min(100, Math.round((Math.min(staySec, elapsed) / Math.max(1, staySec)) * 100))}%`;
    if (left > 0) {
      submitBtn.disabled = true; submitBtn.textContent = t('stay_wait_btn', { sec: left });
      if (timerNote) { timerNote.textContent = t('stay_wait_note', { sec: left }); timerNote.className = 'small-desc stay-note-wait'; }
    } else {
      clearInterval(AppState.timers.taskStay); submitBtn.disabled = false; submitBtn.textContent = t('stay_ready_btn');
      if (timerNote) { timerNote.textContent = t('stay_ready_note'); timerNote.className = 'small-desc stay-note-ready'; }
    }
  };
  tick(); AppState.timers.taskStay = setInterval(tick, 1000);
}

function renderProofSubmissionBox(taskId) {
  const task = AppState.tasksMap[taskId], area = $(`work-area-${taskId}`);
  if (!task || !area) return;
  const minProofs = Math.max(2, task.minProofs || 2), minImages = Math.min(minProofs, Math.max(1, task.minImages || 1)), safeId = escapeHtml(taskId);
  area.innerHTML = `
    <div class="proof-box">
      <div class="proof-box-header"><span class="proof-box-hint">${t('proof_header_hint', { mp: minProofs, mi: minImages })}</span><button type="button" class="btn btn-outline btn-sm btn-auto" data-action="reopen-link" data-task-id="${safeId}">${t('reopen_link_btn')}</button></div>
      <div id="stay-timer-note-${safeId}" class="small-desc stay-note-wait"></div>
      <div class="stay-progress-wrap"><div id="stay-progress-fill-${safeId}" class="stay-progress-fill"></div></div>
      <div id="proof-list-${safeId}"></div>
      <button type="button" class="btn btn-outline btn-sm btn-add-proof" data-action="add-proof" data-task-id="${safeId}" data-min-proofs="${minProofs}" data-min-images="${minImages}">+ ${t('add_proof_btn')}</button>
      <label class="pledge-label"><input type="checkbox" id="pledge-check-${safeId}"><span>${t('pledge_text')}</span></label>
      <button type="button" class="btn btn-success" id="submit-proof-btn-${safeId}" data-action="submit-proof" data-task-id="${safeId}" data-min-proofs="${minProofs}" data-min-images="${minImages}">${t('stay_ready_btn')}</button>
    </div>`;
  for (let i = 0; i < minProofs; i++) addProofSlot(taskId, minProofs, minImages);
  startTaskStayCountdown(taskId, getTaskStaySeconds(task.platform));
}

async function openWorkArea(taskId) {
  if (!(await ensureBotVerified())) return;
  const task = AppState.tasksMap[taskId]; if (!task) return;
  haptic('medium');
  const now = Date.now();
  if (!AppState.openedTasks[taskId]) AppState.openedTasks[taskId] = { opened: true, openedAt: now };
  try {
    sessionStorage.setItem(`opened_task_${taskId}`, '1');
    if (!sessionStorage.getItem(`opened_task_at_${taskId}`)) sessionStorage.setItem(`opened_task_at_${taskId}`, String(now));
  } catch {}
  openExternalLink(task.url); renderProofSubmissionBox(taskId);
}

const reopenTaskLink = taskId => { const tsk = AppState.tasksMap[taskId]; if (tsk) openExternalLink(tsk.url); };

function renumberProofSlots(taskId, minProofs, minImages) {
  const list = $(`proof-list-${taskId}`); if (!list) return;
  Array.from(list.children).forEach((el, i) => {
    const idx = i + 1, lbl = el.querySelector('.js-slot-title');
    if (lbl) lbl.innerHTML = `${t('proof_slot_title', { idx })} ${idx <= minImages ? `<span class="proof-req-tag-inline">(${t('proof_req_img')})</span>` : `<span class="proof-opt-tag-inline">(${t('proof_opt_img')})</span>`}`;
  });
}

function addProofSlot(taskId, minProofs = 2, minImages = 1) {
  const list = $(`proof-list-${taskId}`); if (!list) return;
  const idx = list.children.length + 1, isImgReq = idx <= minImages, safeId = escapeHtml(taskId), div = document.createElement('div');
  div.className = 'proof-item';
  div.innerHTML = `
    <div class="proof-item-header">
      <span class="js-slot-title">${t('proof_slot_title', { idx })} ${isImgReq ? `<span class="proof-req-tag-inline">(${t('proof_req_img')})</span>` : `<span class="proof-opt-tag-inline">(${t('proof_opt_img')})</span>`}</span>
      ${idx > minProofs ? `<button type="button" class="proof-remove-btn" data-action="remove-proof" data-task-id="${safeId}" data-min-proofs="${minProofs}" data-min-images="${minImages}">${t('proof_remove')}</button>` : ''}
    </div>
    <input type="file" accept="image/*" class="form-control js-proof-file proof-file-input">
    <img class="proof-preview">
    <input type="text" class="form-control js-proof-text" placeholder="${t('proof_text_ph')}">`;
  list.appendChild(div);
}

const removeProofSlot = (btn, taskId, minProofs, minImages) => { btn.closest('.proof-item').remove(); renumberProofSlots(taskId, minProofs, minImages); };

async function previewProofFile(input) {
  const img = input.nextElementSibling;
  if (!input.files?.[0]) { delete input.dataset.base64; delete input.dataset.imgHash; img.style.display = 'none'; return; }
  AppState.activeCompressions++;
  try {
    const { dataUrl, hash } = await compressImage(input.files[0]);
    if (getUsedProofHashes().includes(hash)) {
      input.value = ''; delete input.dataset.base64; delete input.dataset.imgHash; img.style.display = 'none';
      return showToast(t('proof_dup_global'), true);
    }
    input.dataset.base64 = dataUrl; input.dataset.imgHash = hash; img.src = dataUrl; img.style.display = 'block';
  } catch (e) {
    input.value = ''; delete input.dataset.base64; delete input.dataset.imgHash; img.style.display = 'none';
    showToast(e.message || 'Image error', true);
  } finally { AppState.activeCompressions = Math.max(0, AppState.activeCompressions - 1); }
}

async function submitTaskProof(taskId, minProofs, minImages = 1) {
  if (!(await ensureBotVerified())) return;
  if (AppState.activeCompressions > 0) return showToast(t('proof_processing'), true);

  const task = AppState.tasksMap[taskId], staySec = getTaskStaySeconds(task?.platform), openedAt = getOpenedTaskTimestamp(taskId);
  if (!openedAt || Math.floor((Date.now() - openedAt) / 1000) < staySec) {
    return showToast(t('ad_wait_more', { sec: openedAt ? Math.max(1, staySec - Math.floor((Date.now() - openedAt) / 1000)) : staySec }), true);
  }
  const pledge = $(`pledge-check-${taskId}`);
  if (pledge && !pledge.checked) return showToast(t('proof_pledge_req'), true);
  const lockKey = `submit_${taskId}`; if (AppState.inFlight.has(lockKey)) return;

  const list = $(`proof-list-${taskId}`); if (!list) return;
  const proofs = [], slotImgHashes = new Set(), slotTexts = new Set(), usedGlobal = getUsedProofHashes();
  let imageCount = 0;

  for (const item of list.querySelectorAll('.proof-item')) {
    const fIn = item.querySelector('.js-proof-file'), tIn = item.querySelector('.js-proof-text');
    const image = isSafeProofImage(fIn.dataset.base64) ? fIn.dataset.base64 : '', imgHash = fIn.dataset.imgHash || '', text = tIn.value.trim();
    if (image) {
      if (imgHash && usedGlobal.includes(imgHash)) return showToast(t('proof_dup_global'), true);
      if (imgHash && slotImgHashes.has(imgHash)) return showToast(t('proof_dup_slot'), true);
      if (imgHash) slotImgHashes.add(imgHash);
      imageCount++;
    }
    if (text) {
      if (isSpamOrFakeText(text)) return showToast(t('proof_spam', { txt: text }), true);
      const norm = text.toLowerCase();
      if (!image && slotTexts.has(norm)) return showToast(t('proof_dup_text'), true);
      slotTexts.add(norm);
    }
    if (image || text.length >= 3) proofs.push({ image, text });
  }

  if (imageCount < minImages) return showToast(t('proof_need_imgs', { mi: minImages }), true);
  if (proofs.length < minProofs) return showToast(t('proof_need_total', { mp: minProofs }), true);

  const btn = $(`submit-proof-btn-${taskId}`);
  AppState.inFlight.add(lockKey); btn.disabled = true; btn.textContent = t('proof_submitting');
  try {
    await apiCall('/api/tasks/submit', { taskId, proofs, proofHashes: Array.from(slotImgHashes), staySeconds: Math.floor((Date.now() - openedAt) / 1000) }, 25000);
    saveUsedProofHashes(Array.from(slotImgHashes));
    delete AppState.openedTasks[taskId];
    try { sessionStorage.removeItem(`opened_task_${taskId}`); sessionStorage.removeItem(`opened_task_at_${taskId}`); } catch {}
    AppState.mySubs[taskId] = { taskId, taskTitle: task?.title || '', platform: task?.platform || 'website', reward: task?.reward || 0, status: 'pending', updatedAt: Date.now() };
    saveMySubsCache(); showToast(t('proof_submitted'));
    if ($(`work-area-${taskId}`)) $(`work-area-${taskId}`).innerHTML = `<button type="button" class="btn" disabled>${t('task_pending_disabled')}</button>`;
    if (document.body.dataset.page === 'tasks') paintFilteredTasks($('tasks-container'), document.querySelector('.filter-btn.active')?.dataset.platform || 'all', $('task-search-input')?.value.trim().toLowerCase() || '');
    else if (document.body.dataset.page === 'home') renderHomeRecentTasks();
  } catch (err) {
    btn.disabled = false; btn.textContent = t('stay_ready_btn'); showToast(err.message || 'Submit failed', true);
  } finally { AppState.inFlight.delete(lockKey); }
}

// ১৩. নতুন কাজ পোস্ট ও বায়ার রিভিউ
function ensureCreateTabsLayout() {
  const form = $('create-task-form'), myContainer = $('my-tasks-container');
  if (!form || !myContainer || $('create-tab-switch')) return;
  const formCard = form.closest('.card'); if (!formCard) return;

  const tabSwitch = document.createElement('div'); tabSwitch.id = 'create-tab-switch'; tabSwitch.className = 'tab-switch';
  tabSwitch.innerHTML = `<button type="button" class="tab-btn active" data-create-tab="form">${t('create_tab_new')}</button><button type="button" class="tab-btn" data-create-tab="my-tasks">${t('create_tab_mine')} <span id="create-pending-badge"></span></button>`;
  const myWrap = document.createElement('div'); myWrap.id = 'tab-create-my-tasks'; myWrap.style.display = 'none';

  formCard.parentNode.insertBefore(tabSwitch, formCard);
  myContainer.parentNode.insertBefore(myWrap, myContainer);
  if (myContainer.previousElementSibling?.classList.contains('section-title')) myWrap.appendChild(myContainer.previousElementSibling);
  myWrap.appendChild(myContainer);

  tabSwitch.addEventListener('click', e => {
    const btn = e.target.closest('[data-create-tab]'); if (!btn) return;
    haptic('light'); tabSwitch.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active')); btn.classList.add('active');
    const mode = btn.dataset.createTab;
    formCard.style.display = mode === 'form' ? 'block' : 'none';
    myWrap.style.display = mode === 'my-tasks' ? 'block' : 'none';
  });
}

function enhanceCreatePlatformSelectUI() {
  const pSel = $('task-platform'), aSel = $('task-action'); if (!pSel || !aSel) return;
  const prev = pSel.value || 'website';
  pSel.innerHTML = Object.entries(PLATFORM_CONFIG).map(([k, c]) => `<option value="${escapeHtml(k)}">${escapeHtml(c.name)}</option>`).join('');
  if (PLATFORM_CONFIG[prev]) pSel.value = prev;
  const syncActions = () => {
    const acts = PLATFORM_ACTIONS[pSel.value] || ['Follow / Subscribe', 'Like & Comment', 'Share / Post'], cur = aSel.value;
    aSel.innerHTML = acts.map(a => `<option value="${escapeHtml(a)}">${escapeHtml(a)}</option>`).join('');
    if (acts.includes(cur)) aSel.value = cur;
  };
  syncActions();
  if (!pSel.dataset.boundChange) { pSel.dataset.boundChange = '1'; pSel.addEventListener('change', syncActions); }
}

function ensureCreateRuleUI() {
  if ($('task-rule-mode-group')) return;
  const pGrp = $('task-proof-note')?.closest('.form-group'); if (!pGrp) return;
  const rg = document.createElement('div'); rg.className = 'form-group'; rg.id = 'task-rule-mode-group';
  rg.innerHTML = `
    <label id="lbl-rule-mode">${t('rule_mode_label')}</label>
    <div class="tab-switch rule-mode-switch"><button type="button" class="tab-btn active js-rule-mode-btn" data-mode="preset">${t('rule_preset_btn')}</button><button type="button" class="tab-btn js-rule-mode-btn" data-mode="custom">${t('rule_custom_btn')}</button></div>
    <input type="hidden" id="task-rule-mode" value="preset">
    <div id="preset-rule-preview" class="info-box"></div>
    <div id="custom-rule-box" class="hidden-box"><textarea id="task-custom-rules" class="form-control" rows="4" placeholder="${t('rule_custom_ph')}"></textarea><button type="button" id="btn-copy-preset-to-custom" class="btn btn-outline btn-sm btn-copy-preset">${t('rule_copy_preset')}</button></div>`;
  pGrp.parentNode.insertBefore(rg, pGrp);
}

function syncCreatePageLabels() {
  const newBtn = document.querySelector('[data-create-tab="form"]'), mineBtn = document.querySelector('[data-create-tab="my-tasks"]');
  if (newBtn) newBtn.textContent = t('create_tab_new');
  if (mineBtn) mineBtn.innerHTML = `${t('create_tab_mine')} ${$('create-pending-badge')?.outerHTML || '<span id="create-pending-badge"></span>'}`;
  if ($('lbl-rule-mode')) $('lbl-rule-mode').textContent = t('rule_mode_label');
  const pBtn = document.querySelector('.js-rule-mode-btn[data-mode="preset"]'), cBtn = document.querySelector('.js-rule-mode-btn[data-mode="custom"]');
  if (pBtn) pBtn.textContent = t('rule_preset_btn'); if (cBtn) cBtn.textContent = t('rule_custom_btn');
  if ($('task-custom-rules')) $('task-custom-rules').placeholder = t('rule_custom_ph');
  if ($('btn-copy-preset-to-custom')) $('btn-copy-preset-to-custom').textContent = t('rule_copy_preset');

  const minR = getMinTaskRewardLimit(), maxR = Math.max(minR, round2(AppState.settings.maxTaskReward || 500));
  if ($('reward-range-hint')) $('reward-range-hint').textContent = t('reward_range_hint', { min: moneyDual(minR), max: moneyBdt(maxR) });
  if ($('create-task-submit') && !$('create-task-submit').disabled) $('create-task-submit').textContent = t('create_submit_btn');
  if ($('task-platform') && $('task-action') && $('preset-rule-preview')) {
    $('preset-rule-preview').innerHTML = `<b>${t('rule_default_prefix')}</b><br>${escapeHtml(getPresetTaskRule($('task-platform').value, $('task-action').value)).replace(/\n/g, '<br>')}`;
  }
}

function initCreateShell() {
  ensureCreateTabsLayout(); enhanceCreatePlatformSelectUI(); ensureCreateRuleUI();
  const pSel = $('task-platform'), aSel = $('task-action'), modeIn = $('task-rule-mode'), pPrev = $('preset-rule-preview'), cBox = $('custom-rule-box'), cIn = $('task-custom-rules');
  if (!pSel || !aSel) return;

  const syncPreset = () => { if (pPrev) pPrev.innerHTML = `<b>${t('rule_default_prefix')}</b><br>${escapeHtml(getPresetTaskRule(pSel.value, aSel.value)).replace(/\n/g, '<br>')}`; };
  if (!pSel.dataset.boundPresetSync) { pSel.dataset.boundPresetSync = '1'; pSel.addEventListener('change', syncPreset); aSel.addEventListener('change', syncPreset); }
  syncPreset();

  document.querySelectorAll('.js-rule-mode-btn').forEach(btn => {
    if (btn.dataset.boundRuleMode === '1') return;
    btn.dataset.boundRuleMode = '1';
    btn.addEventListener('click', () => {
      haptic('light'); document.querySelectorAll('.js-rule-mode-btn').forEach(b => b.classList.remove('active')); btn.classList.add('active');
      const isCustom = (modeIn.value = btn.dataset.mode) === 'custom';
      setElVisible(pPrev, !isCustom); setElVisible(cBox, isCustom);
      if (isCustom) setTimeout(() => cIn.focus(), 50);
    });
  });

  const copyBtn = $('btn-copy-preset-to-custom');
  if (copyBtn && !copyBtn.dataset.boundCopy) {
    copyBtn.dataset.boundCopy = '1';
    copyBtn.addEventListener('click', () => { cIn.value = getPresetTaskRule(pSel.value, aSel.value); cIn.focus(); showToast(t('rule_copied_toast')); });
  }

  const rIn = $('task-reward'), qIn = $('task-quantity'), mpIn = $('task-min-proofs'), miIn = $('task-min-images'), cEl = $('total-cost');
  const minR = getMinTaskRewardLimit(), maxR = Math.max(minR, round2(AppState.settings.maxTaskReward || 500));
  rIn.min = minR; rIn.max = maxR; if (!rIn.dataset.userEdited) rIn.value = minR;
  syncCreatePageLabels();

  const syncImgMax = () => { const mp = Math.max(2, Math.min(10, parseInt(mpIn.value, 10) || 2)); miIn.max = mp; if ((parseInt(miIn.value, 10) || 1) > mp) miIn.value = mp; };
  const updateCost = () => { cEl.textContent = moneyDual(Math.max(0, (parseFloat(rIn.value) || 0) * (parseInt(qIn.value, 10) || 0))); };

  if (!rIn.dataset.boundCalc) {
    rIn.dataset.boundCalc = '1';
    mpIn.addEventListener('input', syncImgMax);
    $('btn-reward-minus').addEventListener('click', () => { rIn.dataset.userEdited = '1'; const m = getMinTaskRewardLimit(); rIn.value = Math.max(m, round2((parseFloat(rIn.value) || m) - 1)); updateCost(); });
    $('btn-reward-plus').addEventListener('click', () => { rIn.dataset.userEdited = '1'; const m = getMinTaskRewardLimit(), mx = Math.max(m, round2(AppState.settings.maxTaskReward || 500)); rIn.value = Math.min(mx, round2((parseFloat(rIn.value) || m) + 1)); updateCost(); });
    rIn.addEventListener('input', () => { rIn.dataset.userEdited = '1'; updateCost(); });
    qIn.addEventListener('input', updateCost);
  }
  syncImgMax(); updateCost();

  const form = $('create-task-form');
  if (form && !form.dataset.boundSubmit) {
    form.dataset.boundSubmit = '1';
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!(await ensureBotVerified())) return;
      const submitBtn = $('create-task-submit'); if (submitBtn.disabled) return;

      const curMin = getMinTaskRewardLimit(), curMax = Math.max(curMin, round2(AppState.settings.maxTaskReward || 500));
      const platform = pSel.value, action = aSel.value, title = $('task-title').value.trim();
      const reward = round2(parseFloat(rIn.value)), quantity = parseInt(qIn.value, 10);
      const minProofs = Math.max(2, Math.min(10, parseInt(mpIn.value, 10) || 2)), minImages = Math.max(1, Math.min(minProofs, parseInt(miIn.value, 10) || 1));
      const safeUrl = normalizeUrl($('task-url').value), userNote = $('task-proof-note').value.trim();
      const ruleMode = modeIn ? modeIn.value : 'preset', customRule = cIn ? cIn.value.trim() : '';

      if (title.length < 6) return showToast(t('create_err_title'), true);
      if (ruleMode === 'custom' && customRule.length < 10) return showToast(t('create_err_rule'), true);
      if (!Number.isFinite(reward) || reward < curMin || reward > curMax) return showToast(t('create_err_reward', { min: moneyBdt(curMin), max: moneyBdt(curMax) }), true);
      if (!Number.isInteger(quantity) || quantity < 1) return showToast(t('create_err_qty'), true);
      if (round2(reward * quantity) > round2(AppState.user?.balance || 0)) return showToast(t('create_err_bal'), true);
      if (!safeUrl) return showToast(t('create_err_url'), true);

      const finalRules = ruleMode === 'custom' ? customRule : getPresetTaskRule(platform, action);
      const packedNote = ruleMode === 'custom' ? `${CUSTOM_RULE_MARKER}\n${customRule}\n${PROOF_NOTE_MARKER}\n${userNote}` : userNote;

      submitBtn.disabled = true; submitBtn.textContent = t('create_submitting');
      try {
        const res = await apiCall('/api/tasks/create', { platform, action, title, url: safeUrl, reward, quantity, minProofs, minImages, ruleMode, rules: finalRules, proofNote: packedNote });
        AppState.user.balance = round2(res.balance); AppState.user.tasksCreated = (AppState.user.tasksCreated || 0) + 1;
        updateBalanceUI(); invalidateTasksCache(); e.target.reset();
        delete rIn.dataset.userEdited; rIn.value = curMin; mpIn.value = 2; miIn.value = 1;
        if (modeIn) {
          modeIn.value = 'preset';
          document.querySelectorAll('.js-rule-mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === 'preset'));
          setElVisible(pPrev, true); setElVisible(cBox, false);
        }
        enhanceCreatePlatformSelectUI(); syncPreset(); syncImgMax(); updateCost();
        showToast(t('create_success')); await renderMyTasks();
        document.querySelector('[data-create-tab="my-tasks"]')?.click();
      } catch (err) { showToast(err.message || 'Publish failed!', true); }
      finally { submitBtn.disabled = false; submitBtn.textContent = t('create_submit_btn'); }
    });
  }

  const myContainer = $('my-tasks-container');
  if (myContainer && !myContainer.dataset.boundClick) {
    myContainer.dataset.boundClick = '1';
    myContainer.addEventListener('click', async e => {
      const thumb = e.target.closest('.proof-thumb'); if (thumb?.src) return zoomProof(thumb.src);
      const btn = e.target.closest('[data-action]'); if (!btn) return;
      const { action, taskId, workerId } = btn.dataset;
      if (action === 'approve-proof') await approveProof(taskId, workerId, btn);
      else if (action === 'reject-proof') await rejectProof(taskId, workerId, btn);
      else if (action === 'toggle-pause') await toggleTaskPause(taskId, btn);
      else if (action === 'delete-task') await deleteMyTask(taskId, btn);
    });
  }
}

async function renderMyTasks() {
  const container = $('my-tasks-container');
  if (!container || !AppState.user?.id || !AppState.authReady) return;
  if (!container.innerHTML.trim()) container.innerHTML = renderSkeletonCards(2);

  try {
    const snap = await withTimeout(rtdb.ref('tasks').orderByChild('creatorId').equalTo(AppState.user.id).once('value'), 9000);
    const myTasks = Object.values(snap.val() || {}).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    myTasks.forEach(x => { AppState.tasksMap[x.id] = x; });

    const badgeEl = $('create-pending-badge');
    if (!myTasks.length) {
      if (badgeEl) badgeEl.innerHTML = '';
      if ($('my-tasks-container')) $('my-tasks-container').innerHTML = `<div class="card empty-state">${t('my_tasks_empty')}</div>`;
      return;
    }

    const subsSnaps = await Promise.all(myTasks.map(x => {
      const hasPending = Number(x.pendingCount) > 0 || (x.pendingCount === undefined && x.status !== 'completed');
      return hasPending ? withTimeout(rtdb.ref(`submissions/${x.id}`).once('value'), 7000).catch(() => null) : Promise.resolve(null);
    }));
    const target = $('my-tasks-container'); if (!target) return;

    let totalPending = 0;
    subsSnaps.forEach(s => { if (s) totalPending += Object.values(s.val() || {}).filter(x => x.status === 'pending').length; });
    if ($('create-pending-badge')) $('create-pending-badge').innerHTML = totalPending > 0 ? `<span class="pending-count-pill">${totalPending}</span>` : '';

    target.innerHTML = myTasks.map((tItem, i) => {
      const sVal = subsSnaps[i] ? Object.values(subsSnaps[i].val() || {}) : [];
      const pendingSubs = sVal.filter(x => x.status === 'pending');
      const appVal = subsSnaps[i] ? sVal.filter(x => x.status === 'approved').length : (tItem.approvedCount || 0);
      const rejVal = subsSnaps[i] ? sVal.filter(x => x.status === 'rejected').length : (tItem.rejectedCount || 0);
      const approved = tItem.approvedCount || 0, pct = Math.min(100, Math.round((approved / Math.max(1, tItem.quantity)) * 100)), safeId = escapeHtml(tItem.id);

      const pendingHtml = pendingSubs.map(s => `
        <div class="review-card">
          <div class="review-worker-name">${escapeHtml(s.workerName)} (ID: ${escapeHtml(s.workerId)})</div>
          <div class="proof-thumbs">${(s.proofs || []).map((p, idx) => `<div class="proof-entry">${isSafeProofImage(p.image) ? `<img src="${p.image}" class="proof-thumb" loading="lazy">` : ''}${p.text ? `<div><b>#${idx + 1}:</b> ${escapeHtml(p.text)}</div>` : ''}</div>`).join('')}</div>
          <div class="two-col">
            <button type="button" class="btn btn-success btn-sm" data-action="approve-proof" data-task-id="${safeId}" data-worker-id="${escapeHtml(s.workerId)}">${t('btn_approve')}</button>
            <button type="button" class="btn btn-danger btn-sm" data-action="reject-proof" data-task-id="${safeId}" data-worker-id="${escapeHtml(s.workerId)}">${t('btn_reject')}</button>
          </div>
        </div>`).join('');

      const isDone = tItem.status === 'completed' || approved >= tItem.quantity, isPaused = tItem.status === 'paused';
      const pauseBtn = !isDone ? `<button type="button" class="btn ${isPaused ? 'btn-success' : 'btn-outline'} btn-sm" data-action="toggle-pause" data-task-id="${safeId}">${isPaused ? t('btn_resume') : t('btn_pause')}</button>` : `<button type="button" class="btn btn-sm" disabled>${t('btn_done_badge')}</button>`;

      return `
        <div class="task-card task-card-compact pro-task-card system-task-card reveal-card" style="--stagger:${Math.min(i, 8)}">
          <div class="compact-top pro-card-top">${renderPlatformBadgeHtml(tItem.platform)}<div class="tdv-reward-row">${statusPill(tItem.status)}<span class="reward-pill-soft">${money(tItem.reward)}</span></div></div>
          <div class="compact-title pro-card-title">${escapeHtml(tItem.title)}</div>
          <div class="task-chips-row"><span class="soft-chip chip-slots">${t('chip_approved', { n: appVal })}</span><span class="soft-chip chip-photo">${t('chip_rejected', { n: rejVal })}</span><span class="soft-chip ${pendingSubs.length > 0 ? 'chip-urgent' : 'chip-slots'}">${t('chip_pending', { n: pendingSubs.length })}</span></div>
          <div class="progress-bar compact-progress"><div class="progress-fill" style="width:${pct}%"></div></div>
          ${pendingHtml}
          <div class="two-col my-task-actions">${pauseBtn}<button type="button" class="btn btn-danger btn-sm" data-action="delete-task" data-task-id="${safeId}">${t('btn_delete_refund')}</button></div>
        </div>`;
    }).join('');
  } catch (err) {
    console.warn('My tasks load error:', err);
    if ($('my-tasks-container') && !$('my-tasks-container').querySelector('.task-card')) {
      $('my-tasks-container').innerHTML = `<div class="card empty-state"><div class="empty-msg">${t('net_error')}</div><button type="button" class="btn btn-sm btn-auto" onclick="renderMyTasks()">${t('retry_btn')}</button></div>`;
    }
  }
}

async function runOwnerTaskAction(lockKey, btn, path, body, onSuccess, loadingTxt = '') {
  if (AppState.inFlight.has(lockKey)) return;
  AppState.inFlight.add(lockKey);
  const prevHtml = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; if (loadingTxt) btn.textContent = loadingTxt; }
  try {
    const res = await apiCall(path, body);
    invalidateTasksCache();
    onSuccess(res);
    if (document.body.dataset.page === 'create') await renderMyTasks();
    if (document.body.dataset.page === 'admin' && typeof window.renderAdminPanelData === 'function') await window.renderAdminPanelData();
  } catch (err) {
    if (btn && loadingTxt) btn.innerHTML = prevHtml;
    showToast(err.message || 'Action failed!', true);
  } finally {
    AppState.inFlight.delete(lockKey);
    if (btn) btn.disabled = false;
  }
}

const toggleTaskPause = (taskId, btn) => runOwnerTaskAction(`pause_${taskId}`, btn, '/api/tasks/toggle', { taskId }, res => {
  const st = res?.status || res?.task?.status || 'paused';
  if (AppState.tasksMap[taskId]) AppState.tasksMap[taskId].status = st;
  showToast(st === 'paused' ? t('pause_msg') : t('resume_msg'));
}, t('pause_updating'));

const approveProof = (taskId, workerId, btn) => runOwnerTaskAction(`approve_${taskId}_${workerId}`, btn, '/api/tasks/approve', { taskId, workerId }, () => showToast(t('approve_ok')));

async function rejectProof(taskId, workerId, btn) {
  const reason = await showPrompt(t('reject_prompt'), t('reject_title'), t('reject_ph'));
  if (reason !== null) await runOwnerTaskAction(`reject_${taskId}_${workerId}`, btn, '/api/tasks/reject', { taskId, workerId, reason: reason || t('reject_default') }, () => showToast(t('reject_ok')));
}

async function deleteMyTask(taskId, btn) {
  if (await showConfirm(t('delete_confirm'), t('delete_title'))) {
    await runOwnerTaskAction(`delete_${taskId}`, btn, '/api/tasks/delete', { taskId }, res => showToast(t('delete_ok', { amt: moneyDual(res.refund || 0) })));
  }
}

// ১৪. উইথড্রয়াল, মোবাইল রিচার্জ, ডিপোজিট ও পেমেন্ট প্রুফ
function renderAdminEntryCard() {
  if (!isAdminUser()) return;
  setElVisible($('admin-section'), false);
  let card = $('admin-entry-card');
  if (!card) {
    const mainEl = document.querySelector('main.container'); if (!mainEl) return;
    card = document.createElement('section'); card.id = 'admin-entry-card'; card.className = 'card hero-card admin-entry-card reveal-card';
    mainEl.appendChild(card);
  }
  setElVisible(card, true);
  card.innerHTML = `<div class="section-title"><span class="animated-gradient-text">${t('admin_card_title')}</span><span class="status-pill status-approved"><span class="live-dot"></span> ADMIN</span></div><p class="small-desc form-group">${t('admin_card_desc')}</p><a href="admin.html" class="btn btn-adsgram">${t('admin_open_btn')}</a>`;
}

window.openWalletView = function(viewType) {
  haptic('light');
  const tabBtn = document.querySelector(`[data-wallet-tab="${viewType}"]`);
  if (tabBtn) { tabBtn.click(); return; }
  closeWalletView(false);
  const el = $(`view-${viewType}`); if (!el) return;
  el.classList.add('active'); document.body.style.overflow = 'hidden'; AppState.activeWalletView = viewType;
  updateTelegramBackButton();
  if (viewType === 'deposit') { syncDepositMethodUI(); updateUsdtPreview('dep'); }
  if (viewType === 'withdraw') { syncWithdrawMethodUI(); updateUsdtPreview('wd'); }
};

window.closeWalletView = function(withHaptic = true) {
  if (withHaptic) haptic('light');
  document.querySelectorAll('.full-screen-view:not(#view-task-detail)').forEach(el => el.classList.remove('active'));
  if (!AppState.activeTaskDetailId) document.body.style.overflow = '';
  AppState.activeWalletView = null; updateTelegramBackButton();
};

function setupPaymentMethodCards(selectEl, methods, gridId) {
  if (!selectEl) return;
  const curVal = methods.includes(selectEl.value) ? selectEl.value : methods[0];
  selectEl.innerHTML = methods.map(m => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
  selectEl.value = curVal;
  selectEl.style.display = 'none';

  let grid = $(gridId);
  if (!grid) {
    grid = document.createElement('div');
    grid.id = gridId;
    grid.className = 'pm-grid';
    selectEl.after(grid);
    grid.addEventListener('click', e => {
      const card = e.target.closest('.pm-card');
      if (!card) return;
      const val = card.dataset.method;
      if (!val || selectEl.value === val) return;
      selectEl.value = val;
      syncPaymentMethodCardsActive(gridId, val);
      selectEl.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  grid.innerHTML = methods.map(m => {
    const label = m === 'Mobile Recharge' && AppState.lang === 'bn' ? 'মোবাইল রিচার্জ' : m;
    return `<button type="button" class="pm-card ${selectEl.value === m ? 'active' : ''}" data-method="${escapeHtml(m)}"><span class="pm-card-icon">${getPaymentLogoSvg(m, 24)}</span><span class="pm-card-name">${escapeHtml(label)}</span></button>`;
  }).join('');
}

function syncPaymentMethodCardsActive(gridId, val) {
  const grid = $(gridId); if (!grid) return;
  grid.querySelectorAll('.pm-card').forEach(btn => btn.classList.toggle('active', btn.dataset.method === val));
}

function setupUsdtWalletEnhancements() {
  ensurePaymentUiStyles();
  const netOpts = '<option value="BEP20">USDT (BEP20 - BSC)</option><option value="TRC20">USDT (TRC20 - TRON)</option><option value="TON">TON / USDT (TON Network)</option><option value="Binance Pay">Binance Pay ID (USDT)</option>';
  const opOpts = RECHARGE_OPERATORS.map(op => `<option value="${escapeHtml(op)}">${escapeHtml(op)}</option>`).join('');

  setupPaymentMethodCards($('dep-method'), DEPOSIT_METHODS, 'dep-pm-grid');
  setupPaymentMethodCards($('wd-method'), WITHDRAW_METHODS, 'wd-pm-grid');

  [
    { p: 'dep', form: $('deposit-form'), method: $('dep-method'), amt: $('dep-amount'), afterMethod: () => { syncDepositMethodUI(); updateUsdtPreview('dep', true); }, afterNet: () => renderDepositMethodsInfo() },
    { p: 'wd', form: $('withdraw-form'), method: $('wd-method'), amt: $('wd-amount'), addHint: true, afterMethod: () => { syncWithdrawMethodUI(); updateUsdtPreview('wd', true); }, afterNet: () => syncWithdrawMethodUI() }
  ].forEach(({ p, form, method, amt, addHint, afterMethod, afterNet }) => {
    if (!form || !method || !amt || $(`${p}-usdt-box`)) return;
    const netDiv = document.createElement('div'); netDiv.className = 'form-group hidden-box'; netDiv.id = `${p}-usdt-net-group`;
    netDiv.innerHTML = `<label>${t('usdt_net_label')}</label><select id="${p}-usdt-network" class="form-control">${netOpts}</select>`;
    method.closest('.form-group').after(netDiv);

    if (p === 'wd') {
      const opDiv = document.createElement('div'); opDiv.className = 'form-group hidden-box'; opDiv.id = 'wd-recharge-op-group';
      opDiv.innerHTML = `<label id="lbl-wd-recharge-op">${t('wd_recharge_op_lbl')}</label><select id="wd-recharge-operator" class="form-control">${opOpts}</select>`;
      netDiv.after(opDiv);
      $('wd-recharge-operator')?.addEventListener('change', () => { haptic('light'); syncWithdrawMethodUI(); });
    }

    if (addHint) {
      const h = document.createElement('div'); h.id = 'wd-method-info'; h.className = 'info-box';
      ($('wd-recharge-op-group') || netDiv).after(h);
    }

    const calcDiv = document.createElement('div'); calcDiv.id = `${p}-usdt-box`; calcDiv.className = 'usdt-calc-box hidden-box';
    calcDiv.innerHTML = `<div class="usdt-calc-head"><span class="usdt-calc-title">${getPlatformLogoSvg('usdt', 15)} ${t('usdt_calc_title')}</span><span id="${p}-usdt-rate-lbl" class="usdt-rate-lbl"></span></div><div class="stepper-row"><input type="number" id="${p}-usdt-input" step="any" min="0" class="form-control" placeholder="${t('usdt_input_ph')}"><span class="usdt-unit-tag">USDT</span></div><div id="${p}-usdt-preview" class="small-desc usdt-preview-text"></div>`;
    amt.closest('.form-group').appendChild(calcDiv);

    const usdtIn = $(`${p}-usdt-input`), netSel = $(`${p}-usdt-network`);
    usdtIn.addEventListener('input', () => {
      const u = parseFloat(usdtIn.value) || 0; amt.value = u > 0 ? usdtToBdt(u) : '';
      if (p === 'wd') amt.dispatchEvent(new Event('input'));
      updateUsdtPreview(p, false);
    });
    amt.addEventListener('input', () => updateUsdtPreview(p, true));
    method.addEventListener('change', () => { haptic('light'); syncPaymentMethodCardsActive(`${p}-pm-grid`, method.value); afterMethod(); });
    netSel?.addEventListener('change', () => { haptic('light'); afterNet(); });
  });
}

function syncDepositMethodUI() {
  const sel = $('dep-method');
  if (sel) setupPaymentMethodCards(sel, DEPOSIT_METHODS, 'dep-pm-grid');
  const method = sel?.value || 'bKash', isCrypto = method === 'TON / USDT';
  const lbl = document.querySelector('label[for="dep-sender"]'), sender = $('dep-sender');
  syncPaymentMethodCardsActive('dep-pm-grid', method);
  setElVisible($('dep-usdt-net-group'), isCrypto);
  setElVisible($('dep-usdt-box'), isCrypto);
  if (lbl) lbl.textContent = isCrypto ? t('dep_sender_lbl_crypto') : t('dep_sender_lbl_mobile', { method });
  if (sender) sender.placeholder = isCrypto ? 'Wallet Address / Binance ID' : '017XXXXXXXX';
  renderDepositMethodsInfo();
}

function syncWithdrawMethodUI() {
  const sel = $('wd-method'), s = AppState.settings;
  if (sel) setupPaymentMethodCards(sel, WITHDRAW_METHODS, 'wd-pm-grid');
  const method = sel?.value || 'bKash', isCrypto = method === 'TON / USDT', isRecharge = method === 'Mobile Recharge';
  const net = $('wd-usdt-network')?.value || 'BEP20', op = $('wd-recharge-operator')?.value || 'Grameenphone';
  const lbl = document.querySelector('label[for="wd-account"]'), acc = $('wd-account'), info = $('wd-method-info');
  syncPaymentMethodCardsActive('wd-pm-grid', method);
  setElVisible($('wd-usdt-net-group'), isCrypto);
  setElVisible($('wd-usdt-box'), isCrypto);
  setElVisible($('wd-recharge-op-group'), isRecharge);
  if ($('lbl-wd-recharge-op')) $('lbl-wd-recharge-op').textContent = t('wd_recharge_op_lbl');

  const feePct = Math.max(0, round2(s.withdrawFeePercent || 0));
  if ($('withdraw-limit-hint')) {
    const minStr = isCrypto ? moneyDual(s.minWithdraw) : moneyBdt(s.minWithdraw);
    $('withdraw-limit-hint').textContent = t('wd_limit', { min: minStr, max: moneyBdt(s.maxWithdraw), fee: feePct > 0 ? t('wd_fee_yes', { fee: feePct }) : t('wd_fee_no') });
  }

  if (lbl) lbl.textContent = isCrypto ? t('wd_account_lbl_crypto', { net }) : isRecharge ? t('wd_account_lbl_recharge') : t('wd_account_lbl_mobile', { method });
  if (acc) acc.placeholder = isCrypto ? `${net} Wallet / Binance ID` : '017XXXXXXXX';
  if (info) {
    const hintText = isCrypto ? t('wd_method_hint_crypto', { net, rate: getUsdtRate() }) : isRecharge ? t('wd_method_hint_recharge', { op }) : t('wd_method_hint_mobile', { method });
    info.innerHTML = `<div class="pm-inline-row">${getPaymentLogoSvg(method, 22)}<span>${escapeHtml(hintText)}</span></div>`;
  }
}

function updateUsdtPreview(p, syncInput = true) {
  const method = $(`${p}-method`)?.value || 'bKash';
  if (method !== 'TON / USDT') return;
  const amtEl = $(`${p}-amount`), usdtIn = $(`${p}-usdt-input`), rateLbl = $(`${p}-usdt-rate-lbl`), prev = $(`${p}-usdt-preview`);
  if (!amtEl || !prev) return;
  const rate = getUsdtRate(), bdt = round2(parseFloat(amtEl.value) || 0);
  if (rateLbl) rateLbl.textContent = `1 USDT = ৳ ${rate}`;
  if (syncInput && usdtIn && document.activeElement !== usdtIn) usdtIn.value = bdt > 0 ? formatUsdtNumber(bdtToUsdt(bdt)) : '';
  if (p === 'dep') {
    prev.textContent = bdt > 0 ? t('usdt_dep_preview', { bdt: moneyBdt(bdt), usdt: formatUsdtNumber(bdtToUsdt(bdt)) }) : t('usdt_dep_empty');
  } else {
    const feePct = Math.max(0, round2(AppState.settings.withdrawFeePercent || 0)), netBdt = Math.max(0, round2(bdt - round2(bdt * (feePct / 100))));
    prev.textContent = bdt > 0 ? t('usdt_wd_preview', { bdt: moneyBdt(netBdt), usdt: formatUsdtNumber(bdtToUsdt(netBdt)) }) : t('usdt_wd_empty');
  }
}

function renderDepositMethodsInfo() {
  const depInfo = $('deposit-methods-info'); if (!depInfo) return;
  const s = AppState.settings, method = $('dep-method')?.value || 'bKash', net = $('dep-usdt-network')?.value || 'BEP20';
  const list = [], isMob = ['bKash', 'Nagad'].includes(method);
  const head = isMob ? t('dep_send_selected', { method }) : t('dep_send_crypto', { method: net, rate: getUsdtRate() });

  if (method === 'bKash') list.push({ icon: 'bKash', logo: 'bKash', val: s.bkashNumber, label: 'bKash' });
  else if (method === 'Nagad') list.push({ icon: 'Nagad', logo: 'Nagad', val: s.nagadNumber, label: 'Nagad' });
  else if (net === 'TON') {
    if (s.tonWallet) list.push({ icon: 'TON Wallet', logo: 'TON / USDT', val: s.tonWallet, label: 'TON Wallet' });
    else if (s.usdtWallet) list.push({ icon: 'USDT Wallet', logo: 'TON / USDT', val: s.usdtWallet, label: 'USDT Wallet' });
  } else {
    if (s.usdtWallet) list.push({ icon: `USDT (${net})`, logo: 'TON / USDT', val: s.usdtWallet, label: `USDT (${net})` });
    else if (s.tonWallet) list.push({ icon: 'TON / USDT Wallet', logo: 'TON / USDT', val: s.tonWallet, label: 'TON / USDT Wallet' });
  }

  depInfo.innerHTML = `<div class="dep-send-head pm-inline-row">${getPaymentLogoSvg(method, 20)}<span>${escapeHtml(head)}</span></div>`;
  list.forEach(m => {
    const row = document.createElement('div'); row.className = 'copy-row';
    const span = document.createElement('span'); span.className = 'pm-inline-row';
    span.innerHTML = `${getPaymentLogoSvg(m.logo, 18)}<span>${escapeHtml(m.icon)}: <b class="break-word">${escapeHtml(m.val)}</b></span>`;
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'copy-mini-btn'; btn.textContent = t('copy_btn');
    btn.onclick = () => copyTextValue(m.val, m.label);
    row.append(span, btn); depInfo.appendChild(row);
  });
  const tip = document.createElement('div'); tip.className = 'small-desc'; tip.style.marginTop = '6px'; tip.textContent = isMob ? t('dep_send_tip_mobile') : t('dep_send_tip_crypto');
  depInfo.appendChild(tip);
  if ($('deposit-limit-hint')) $('deposit-limit-hint').textContent = t('dep_limit', { min: isMob ? moneyBdt(s.minDeposit) : moneyDual(s.minDeposit), max: moneyBdt(s.maxDeposit) });
}

function syncProfileHeaderUI() {
  const u = AppState.user || { id: tg?.initDataUnsafe?.user?.id || '—', name: tg?.initDataUnsafe?.user?.first_name || 'লোড হচ্ছে...', referrals: 0, balance: 0 }, s = AppState.settings;
  if ($('profile-name')) $('profile-name').textContent = u.name;
  if ($('profile-id')) $('profile-id').textContent = t('profile_sub', { id: u.id, ref: u.referrals || 0 });
  renderAvatarSafe($('profile-avatar'), u); updateBotVerifyBannerUI();

  const wBtn = document.querySelector('[data-wallet-tab="withdraw"]'), dBtn = document.querySelector('[data-wallet-tab="deposit"]');
  if (wBtn) wBtn.textContent = t('tab_withdraw');
  if (dBtn) dBtn.textContent = t('tab_deposit');

  const supCard = $('profile-support-card'), sup = cleanTgHandle(s.supportUsername), ch = cleanTgHandle(s.channelUsername);
  if (supCard && (sup || ch)) {
    setElVisible(supCard, true);
    const linksBox = $('profile-support-links');
    if (linksBox) {
      linksBox.innerHTML = '';
      [ch, sup].forEach(h => {
        if (!h) return;
        const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-outline btn-sm'; b.textContent = `@${h}`;
        b.onclick = () => openExternalLink(`https://t.me/${h}`); linksBox.appendChild(b);
      });
    }
  } else if (supCard) setElVisible(supCard, false);

  if (isAdminUser()) renderAdminEntryCard();
}

function initProfileShell() {
  ensurePaymentUiStyles();
  const s = AppState.settings; syncProfileHeaderUI();
  const heroCard = document.querySelector('.container .hero-card');
  const balBox = heroCard?.querySelector('.wallet-hero-bal');
  if (heroCard && !heroCard.querySelector('.js-balance-usdt')) {
    const sub = document.createElement('div'); sub.className = 'usdt-sub-pill js-balance-usdt';
    if (balBox) balBox.appendChild(sub);
    else {
      const wg = heroCard.querySelector('.wallet-action-grid');
      wg ? heroCard.insertBefore(sub, wg) : heroCard.appendChild(sub);
    }
    updateBalanceUI();
  }

  document.querySelectorAll('[data-wallet-tab]').forEach(btn => {
    if (btn.dataset.boundWalletTab === '1') return;
    btn.dataset.boundWalletTab = '1';
    btn.addEventListener('click', () => {
      haptic('light');
      const tab = btn.dataset.walletTab;
      document.querySelectorAll('[data-wallet-tab]').forEach(b => b.classList.toggle('active', b.dataset.walletTab === tab));
      setElVisible($('tab-withdraw'), tab === 'withdraw', 'block');
      setElVisible($('tab-deposit'), tab === 'deposit', 'block');
      if (tab === 'deposit') { syncDepositMethodUI(); updateUsdtPreview('dep', true); }
      else { syncWithdrawMethodUI(); updateUsdtPreview('wd', true); }
    });
  });

  setupUsdtWalletEnhancements(); syncDepositMethodUI(); syncWithdrawMethodUI();

  const depAmtEl = $('dep-amount');
  if (depAmtEl) { depAmtEl.min = s.minDeposit; depAmtEl.max = s.maxDeposit; if (!depAmtEl.value) depAmtEl.value = s.minDeposit; updateUsdtPreview('dep', true); }

  const depForm = $('deposit-form');
  if (depForm && !depForm.dataset.boundSubmit) {
    depForm.dataset.boundSubmit = '1';
    depForm.addEventListener('submit', async e => {
      e.preventDefault();
      if (!AppState.user?.id) return showToast(t('connecting'), true);
      const btn = $('dep-submit-btn'); if (btn.disabled) return;
      const curS = AppState.settings, amount = round2(parseFloat($('dep-amount').value)), method = $('dep-method').value, trxId = $('dep-trx').value.trim(), net = $('dep-usdt-network')?.value;
      let sender = $('dep-sender').value.trim();

      if (!Number.isFinite(amount) || amount < curS.minDeposit || amount > curS.maxDeposit) return showToast(t('dep_limit', { min: moneyBdt(curS.minDeposit), max: moneyBdt(curS.maxDeposit) }), true);
      if (sender.length < 4 || trxId.length < 4) return showToast('Invalid Sender or TrxID!', true);
      if (method === 'TON / USDT' && net && !sender.startsWith('[')) sender = `[${net}] ${sender}`;

      btn.disabled = true;
      try {
        await apiCall('/api/wallet/deposit', { method, sender, trxId, amount, usdtAmount: Number(formatUsdtNumber(bdtToUsdt(amount))) });
        e.target.reset(); $('dep-method').value = method; $('dep-amount').value = curS.minDeposit;
        syncDepositMethodUI(); updateUsdtPreview('dep', true); showToast(t('dep_success')); await renderWalletLists();
      } catch (err) { showToast(err.message || 'Deposit error!', true); }
      finally { btn.disabled = false; }
    });
  }

  const feePct = Math.max(0, round2(s.withdrawFeePercent || 0));
  if ($('withdraw-limit-hint')) {
    const isCrypto = $('wd-method')?.value === 'TON / USDT';
    $('withdraw-limit-hint').textContent = t('wd_limit', { min: isCrypto ? moneyDual(s.minWithdraw) : moneyBdt(s.minWithdraw), max: moneyBdt(s.maxWithdraw), fee: feePct > 0 ? t('wd_fee_yes', { fee: feePct }) : t('wd_fee_no') });
  }

  const wdAmtEl = $('wd-amount'), wdFeeHint = $('withdraw-fee-hint');
  const updateWdFee = () => {
    if (!wdAmtEl || !wdFeeHint) return;
    const isCrypto = $('wd-method')?.value === 'TON / USDT';
    const pct = Math.max(0, round2(AppState.settings.withdrawFeePercent || 0)), val = round2(parseFloat(wdAmtEl.value) || 0);
    const netAmt = round2(val - round2(val * (pct / 100)));
    wdFeeHint.textContent = (pct > 0 && val > 0) ? t('wd_fee_preview', { pct, fee: moneyBdt(round2(val * (pct / 100))), net: isCrypto ? moneyDual(netAmt) : moneyBdt(netAmt) }) : '';
  };

  if (wdAmtEl) {
    wdAmtEl.min = s.minWithdraw; wdAmtEl.max = s.maxWithdraw; if (!wdAmtEl.value) wdAmtEl.value = s.minWithdraw;
    if (!wdAmtEl.dataset.boundFee) { wdAmtEl.dataset.boundFee = '1'; wdAmtEl.addEventListener('input', updateWdFee); }
    updateWdFee(); updateUsdtPreview('wd', true);
  }

  const wdCard = document.querySelector('#view-withdraw .hero-card');
  if (wdCard && !wdCard.querySelector('.js-balance-usdt')) { const sub = document.createElement('div'); sub.className = 'usdt-sub-pill js-balance-usdt'; wdCard.appendChild(sub); updateBalanceUI(); }

  const wdForm = $('withdraw-form');
  if (wdForm && !wdForm.dataset.boundSubmit) {
    wdForm.dataset.boundSubmit = '1';
    wdForm.addEventListener('submit', async e => {
      e.preventDefault();
      if (!(await ensureBotVerified())) return;
      const btn = $('wd-submit-btn'); if (btn.disabled) return;
      const curS = AppState.settings, amount = round2(parseFloat(wdAmtEl.value)), method = $('wd-method').value;
      const net = $('wd-usdt-network')?.value, op = $('wd-recharge-operator')?.value || 'Grameenphone';
      let account = $('wd-account').value.trim();

      if (!Number.isFinite(amount) || amount < curS.minWithdraw || amount > curS.maxWithdraw) return showToast(t('wd_limit', { min: moneyBdt(curS.minWithdraw), max: moneyBdt(curS.maxWithdraw), fee: '' }), true);
      if (amount > round2(AppState.user?.balance || 0)) return showToast(t('create_err_bal'), true);

      if (method === 'Mobile Recharge') {
        const norm = account.replace(/[\s-]/g, '').replace(/^\+?88/, '');
        if (!/^01[3-9]\d{8}$/.test(norm)) return showToast(t('wd_err_recharge_num'), true);
        account = `[${op}] ${norm}`;
      } else if (method !== 'TON / USDT') {
        const norm = account.replace(/[\s-]/g, '').replace(/^\+?88/, '');
        if (!/^01[3-9]\d{8,9}$/.test(norm)) return showToast(t('wd_err_mobile_num', { method }), true);
        account = norm;
      } else {
        if (account.length < 6) return showToast('Invalid wallet / Binance ID!', true);
        if (net && !account.startsWith('[')) account = `[${net}] ${account}`;
      }

      btn.disabled = true;
      try {
        const res = await apiCall('/api/wallet/withdraw', { method, account, amount, operator: method === 'Mobile Recharge' ? op : undefined, usdtAmount: Number(formatUsdtNumber(bdtToUsdt(amount))) });
        AppState.user.balance = round2(res.balance); updateBalanceUI();
        e.target.reset(); $('wd-method').value = method; wdAmtEl.value = curS.minWithdraw;
        syncWithdrawMethodUI(); updateWdFee(); updateUsdtPreview('wd', true);
        showToast(t('wd_success')); await renderWalletLists();
      } catch (err) { showToast(err.message || 'Withdraw error!', true); }
      finally { btn.disabled = false; }
    });
  }

  const urlView = new URLSearchParams(window.location.search).get('view');
  if (urlView === 'deposit' || urlView === 'withdraw') openWalletView(urlView);
}

function getWithdrawalSummary(wds = []) {
  const completed = [], pending = [], rejected = [];
  let completedAmt = 0, pendingAmt = 0;
  for (const w of wds) {
    const st = String(w.status || 'pending').toLowerCase();
    const amt = round2(w.netAmount ?? w.amount ?? 0);
    if (st === 'approved' || st === 'completed' || st === 'paid') { completed.push(w); completedAmt += amt; }
    else if (st === 'rejected' || st === 'cancelled') { rejected.push(w); }
    else { pending.push(w); pendingAmt += amt; }
  }
  return { completed, pending, rejected, completedAmt: round2(completedAmt), pendingAmt: round2(pendingAmt) };
}

function buildWithdrawalProofRowHtml(w, locale) {
  const st = String(w.status || 'pending').toLowerCase();
  const isDone = st === 'approved' || st === 'completed' || st === 'paid';
  const proofRef = w.trxId || w.proofId || w.adminNote || w.txHash || '';
  const dt = w.paidAt || w.updatedAt || w.createdAt;
  const amtBdt = round2(w.netAmount ?? w.amount ?? 0);
  const isCrypto = String(w.method || '').toLowerCase().includes('usdt') || String(w.method || '').toLowerCase().includes('ton');
  const amtLabel = isCrypto ? `${moneyBdt(amtBdt)} (${moneyUsdt(amtBdt)})` : moneyBdt(amtBdt);

  return `
    <div class="wd-proof-card">
      <div class="tx-info">
        <div class="pm-inline-row">
          ${getPaymentLogoSvg(w.method, 22)}
          <div class="tx-note break-word">${escapeHtml(w.method)} • ${escapeHtml(w.account)}</div>
        </div>
        <div class="small-desc" style="margin-top:3px">
          <b>${t('wd_proof_amt_lbl')}</b> ${escapeHtml(amtLabel)}
        </div>
        ${proofRef ? `<div class="wd-proof-note ${isDone ? 'is-paid' : ''}">${t('wd_proof_label')} ${escapeHtml(proofRef)}</div>` : (isDone ? `<div class="wd-proof-note is-paid">${t('wd_proof_label')} ${t('status_paid')}</div>` : '')}
        ${isSafeProofImage(w.proofImage) ? `<div style="margin-top:6px"><img src="${w.proofImage}" class="proof-thumb" onclick="zoomProof(this.src)" loading="lazy"></div>` : ''}
        <div class="tx-date">${dt ? new Date(dt).toLocaleString(locale) : ''}</div>
      </div>
      <div style="text-align:right;flex-shrink:0">
        <div class="tx-amount ${isDone ? 'is-plus' : ''}">${money(amtBdt)}</div>
        <div style="margin-top:4px">${statusPill(w.status)}</div>
      </div>
    </div>`;
}

function paintWalletLists() {
  ensurePaymentUiStyles();
  const { deps, wds, wdFilter } = AppState.walletCache, locale = AppState.lang === 'en' ? 'en-US' : 'bn-BD';
  const wdSummary = getWithdrawalSummary(wds);

  if ($('my-deposits-list')) {
    const list = deps.slice(0, 10);
    $('my-deposits-list').innerHTML = list.length
      ? `<div class="history-scroll-box">${list.map(d => `<div class="history-item"><span class="pm-inline-row tx-info">${getPaymentLogoSvg(d.method, 18)}<span class="break-word">${escapeHtml(d.method)} (${escapeHtml(d.trxId)})</span></span><span class="nowrap">${money(d.amount)} ${statusPill(d.status)}</span></div>`).join('')}</div>`
      : `<div class="empty-state">${t('no_deposits')}</div>`;
  }

  if ($('my-withdrawals-list')) {
    const list = wds.slice(0, 12);
    $('my-withdrawals-list').innerHTML = list.length
      ? `<div class="history-scroll-box">${list.map(w => buildWithdrawalProofRowHtml(w, locale)).join('')}</div>`
      : `<div class="empty-state">${t('no_withdraws')}</div>`;
  }

  const histEl = $('history-container');
  if (histEl) {
    const histCardTitle = histEl.closest('.card')?.querySelector('.section-title');
    if (histCardTitle && !histCardTitle.children.length) histCardTitle.textContent = t('tx_section_title');

    const summaryBar = `
      <div class="wd-stats-grid">
        <div class="wd-stat-pill wd-stat-done"><span>${t('wd_stats_completed', { n: wdSummary.completed.length })}</span><span>${money(wdSummary.completedAmt)}</span></div>
        <div class="wd-stat-pill wd-stat-wait"><span>${t('wd_stats_pending', { n: wdSummary.pending.length })}</span><span>${money(wdSummary.pendingAmt)}</span></div>
      </div>
      <div class="sub-filter-bar">
        <button type="button" class="sub-filter-btn ${wdFilter === 'wd-all' ? 'active' : ''}" data-wd-filter="wd-all">${t('tx_filter_all', { n: wds.length })}</button>
        <button type="button" class="sub-filter-btn ${wdFilter === 'wd-done' ? 'active' : ''}" data-wd-filter="wd-done">${t('tx_filter_wd_done', { n: wdSummary.completed.length })}</button>
        <button type="button" class="sub-filter-btn ${wdFilter === 'wd-pending' ? 'active' : ''}" data-wd-filter="wd-pending">${t('tx_filter_wd_pending', { n: wdSummary.pending.length })}</button>
      </div>`;

    let bodyHtml = '';
    if (wdFilter === 'wd-done') {
      bodyHtml = wdSummary.completed.length
        ? `<div class="history-scroll-box">${wdSummary.completed.map(w => buildWithdrawalProofRowHtml(w, locale)).join('')}</div>`
        : `<div class="empty-state">${t('no_wd_completed_filter')}</div>`;
    } else if (wdFilter === 'wd-pending') {
      bodyHtml = wdSummary.pending.length
        ? `<div class="history-scroll-box">${wdSummary.pending.map(w => buildWithdrawalProofRowHtml(w, locale)).join('')}</div>`
        : `<div class="empty-state">${t('no_wd_pending_filter')}</div>`;
    } else {
      bodyHtml = wds.length
        ? `<div class="history-scroll-box">${wds.map(w => buildWithdrawalProofRowHtml(w, locale)).join('')}</div>`
        : `<div class="empty-state">${t('no_history')}</div>`;
    }

    histEl.innerHTML = summaryBar + bodyHtml;
    if (!histEl.dataset.boundToggle) {
      histEl.dataset.boundToggle = '1';
      histEl.addEventListener('click', e => {
        const fBtn = e.target.closest('[data-wd-filter]');
        if (fBtn) { haptic('light'); AppState.walletCache.wdFilter = fBtn.dataset.wdFilter; paintWalletLists(); }
      });
    }
  }
}

async function renderWalletLists() {
  const histEl = $('history-container');
  if (!AppState.user?.id || !AppState.authReady) { if (histEl && !histEl.innerHTML.trim()) histEl.innerHTML = renderSkeletonCards(2); return; }
  if (histEl && !histEl.innerHTML.trim()) histEl.innerHTML = renderSkeletonCards(2);

  try {
    const uid = AppState.user.id;
    const [depSnap, wdSnap] = await Promise.all([
      withTimeout(rtdb.ref(`userDeposits/${uid}`).orderByChild('createdAt').limitToLast(25).once('value'), 9000),
      withTimeout(rtdb.ref(`userWithdrawals/${uid}`).orderByChild('createdAt').limitToLast(100).once('value'), 9000)
    ]);
    const sortDesc = s => Object.values(s.val() || {}).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    AppState.walletCache.deps = sortDesc(depSnap);
    AppState.walletCache.wds = sortDesc(wdSnap);
    paintWalletLists();
  } catch (err) {
    console.warn('Wallet lists fetch error:', err);
    if (histEl && !AppState.walletCache.wds.length) {
      histEl.innerHTML = `<div class="empty-state"><div class="empty-msg">${t('net_error')}</div><button type="button" class="btn btn-sm btn-auto" onclick="renderWalletLists()">${t('retry_btn')}</button></div>`;
    }
  }
}

window.renderMyTasks = renderMyTasks;
window.renderWalletLists = renderWalletLists;

// ১৫. রিয়েলটাইম লিসেনার, প্যারালাল অথ ও অ্যাপ বুটস্ট্র্যাপ
async function loadSettings() {
  try {
    const val = (await withTimeout(rtdb.ref('settings').once('value'), 8000)).val() || {};
    AppState.settings = { ...DEFAULT_SETTINGS, ...val };
    writeJsonCache(CACHE_KEYS.SETTINGS, AppState.settings);
    updateNewsTickerUI(); updateBalanceUI(); updateBotVerifyBannerUI();
    const page = document.body.dataset.page;
    if (page === 'home') { renderHomeSupportBar(); renderHomeAdsShortcut(); syncReferralUI(); }
    else if (page === 'tasks' && !AppState.inFlight.has('monetag_ad_watch') && !AppState.inFlight.has('adsgram_ad_watch')) renderAdsGramSection();
    else if (page === 'create') syncCreatePageLabels();
    else if (page === 'profile') { syncProfileHeaderUI(); syncDepositMethodUI(); syncWithdrawMethodUI(); }
  } catch (err) { console.warn('Settings load error:', err); }
}

function attachRealtimeListeners() {
  const uid = AppState.user?.id;
  if (!uid || AppState.listeningUid === uid) return;
  if (AppState.listeningUid) ['balance', 'botStarted', 'adsToday', 'monetagToday'].forEach(f => rtdb.ref(`users/${AppState.listeningUid}/${f}`).off());
  AppState.listeningUid = uid;

  rtdb.ref(`users/${uid}/balance`).on('value', s => { if (s.exists() && AppState.user) { AppState.user.balance = round2(s.val()); updateBalanceUI(); } });
  rtdb.ref(`users/${uid}/botStarted`).on('value', s => { if (s.exists() && AppState.user) { AppState.user.botStarted = s.val() === true; updateBotVerifyBannerUI(); } });
  ['adsToday', 'monetagToday'].forEach(f => {
    rtdb.ref(`users/${uid}/${f}`).on('value', s => {
      if (s.exists() && AppState.user) {
        AppState.user[f] = s.val();
        if (document.body.dataset.page === 'tasks' && !AppState.inFlight.has('monetag_ad_watch') && !AppState.inFlight.has('adsgram_ad_watch')) renderAdsGramSection();
      }
    });
  });
}

function waitForInitialAuthUser(timeoutMs = 1000) {
  return new Promise(resolve => {
    let settled = false, unsub = null;
    const finish = u => { if (settled) return; settled = true; clearTimeout(timer); unsub?.(); resolve(u || null); };
    const timer = setTimeout(() => finish(firebase.auth().currentUser), timeoutMs);
    unsub = firebase.auth().onAuthStateChanged(u => finish(u));
  });
}

function applyAuthSessionData(authRes) {
  if (!authRes?.user) return;
  AppState.user = authRes.user; AppState.isAdmin = authRes.isAdmin === true;
  try { sessionStorage.setItem(CACHE_KEYS.AUTH_SESSION, JSON.stringify({ user: AppState.user, isAdmin: AppState.isAdmin, savedAt: Date.now() })); } catch {}
  writeJsonCache(CACHE_KEYS.USER, { user: AppState.user, isAdmin: AppState.isAdmin });
  updateBalanceUI(); updateBotVerifyBannerUI();
  if (document.body.dataset.page === 'home') paintHomeUserHeader();
  else if (document.body.dataset.page === 'profile') syncProfileHeaderUI();
}

async function refreshTasksAndMySubs(token = AppState.navToken, force = false) {
  if (!AppState.user?.id || !AppState.authReady) return;
  if (!force && AppState.inFlight.has('fetch_tasks_mysubs')) return;
  AppState.inFlight.add('fetch_tasks_mysubs');
  try {
    const [tasksSnap, mySubsSnap] = await withTimeout(Promise.all([
      rtdb.ref('tasks').orderByChild('status').equalTo('active').once('value'),
      rtdb.ref(`userSubmissions/${AppState.user.id}`).once('value')
    ]), 10000, 'Tasks fetch timeout');
    AppState.mySubs = mySubsSnap.val() || {}; saveMySubsCache();
    const allTasks = Object.values(tasksSnap.val() || {}).filter(x => (x.approvedCount || 0) < x.quantity).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    allTasks.forEach(x => { AppState.tasksMap[x.id] = x; });
    AppState.activeTasks = allTasks; AppState.hasFetchedTasks = true; AppState.lastTasksFetchAt = Date.now();
    writeJsonCache(CACHE_KEYS.TASKS, allTasks.slice(0, 15));

    if (token !== AppState.navToken) return;
    const page = document.body.dataset.page;
    if (page === 'home') { if ($('stat-active')) $('stat-active').textContent = allTasks.length; renderHomeRecentTasks(); }
    else if (page === 'tasks') paintFilteredTasks($('tasks-container'), document.querySelector('.filter-btn.active')?.dataset.platform || 'all', $('task-search-input')?.value.trim().toLowerCase() || '');
  } catch (err) {
    console.warn('Tasks refresh error:', err);
    if (!AppState.activeTasks.length && token === AppState.navToken) {
      const tc = $('tasks-container'), rc = $('recent-tasks-list');
      if (tc) tc.innerHTML = `<div class="card empty-state"><div class="empty-msg">${t('net_error')}</div><button type="button" id="btn-retry-tasks" class="btn btn-sm btn-auto">${t('retry_btn')}</button></div>`;
      if (rc) rc.innerHTML = `<div class="card empty-state"><div class="empty-msg">${t('net_error')}</div><button type="button" class="btn btn-sm btn-auto" onclick="location.reload()">${t('retry_btn')}</button></div>`;
    }
  } finally { AppState.inFlight.delete('fetch_tasks_mysubs'); }
}

async function bootCurrentPage(token = AppState.navToken) {
  const page = document.body.dataset.page, mainEl = document.querySelector('main.container'), mounted = mainEl?.dataset.shellMounted === '1';
  const needTasks = () => AppState.authReady && (!AppState.hasFetchedTasks || Date.now() - AppState.lastTasksFetchAt > TASKS_STALE_MS);
  if (page === 'home') {
    if (!mounted) { initHomeShell(); if (mainEl) mainEl.dataset.shellMounted = '1'; } else { paintHomeUserHeader(); renderHomeRecentTasks(); }
    if (needTasks()) refreshTasksAndMySubs(token);
  } else if (page === 'tasks') {
    if (!mounted) { initTasksShell(); if (mainEl) mainEl.dataset.shellMounted = '1'; }
    if (needTasks()) refreshTasksAndMySubs(token);
  } else if (page === 'create') {
    if (!mounted) { initCreateShell(); if (mainEl) mainEl.dataset.shellMounted = '1'; }
    if (AppState.authReady) renderMyTasks();
  } else if (page === 'profile') {
    if (!mounted) { initProfileShell(); if (mainEl) mainEl.dataset.shellMounted = '1'; } else syncProfileHeaderUI();
    if (AppState.authReady) renderWalletLists();
  } else if (page === 'admin' && AppState.authReady && typeof window.initAdminPage === 'function') {
    await window.initAdminPage();
  }
}

async function authWithRetry() {
  try { return await apiCall('/api/auth', {}, 10000); }
  catch (err) { if (err.status === 401 || err.status === 403) throw err; await new Promise(r => setTimeout(r, 400)); return await apiCall('/api/auth', {}, 12000); }
}

async function initApp() {
  showAppLoader(t('loader_status_init'));
  ensureGlobalModals(); ensureTopbarControls(); renderBottomNav();
  applyStaticTranslations(false); applyTelegramSafeArea(); setupGlobalSoftRouter();

  const cachedSettings = readJsonCache(CACHE_KEYS.SETTINGS);
  if (cachedSettings) { AppState.settings = { ...DEFAULT_SETTINGS, ...cachedSettings }; updateNewsTickerUI(); }

  try {
    const p = JSON.parse(sessionStorage.getItem(CACHE_KEYS.AUTH_SESSION) || 'null');
    if (p?.user && Date.now() - (p.savedAt || 0) < 30 * 60 * 1000) { AppState.user = p.user; AppState.isAdmin = p.isAdmin === true; }
  } catch {}
  if (!AppState.user) { const c = readJsonCache(CACHE_KEYS.USER); if (c?.user) { AppState.user = c.user; AppState.isAdmin = c.isAdmin === true; } }
  if (AppState.user?.id) { const cs = readJsonCache(`${CACHE_KEYS.MYSUBS}_${AppState.user.id}`); if (cs) AppState.mySubs = cs; }

  const cachedTasks = readJsonCache(CACHE_KEYS.TASKS, []);
  if (Array.isArray(cachedTasks) && cachedTasks.length) { cachedTasks.forEach(x => { AppState.tasksMap[x.id] = x; }); AppState.activeTasks = cachedTasks; }

  if (tg) {
    tg.ready(); tg.expand(); applyTelegramSafeArea();
    setTimeout(applyTelegramSafeArea, 150); setTimeout(applyTelegramSafeArea, 450);
    try { tg.setHeaderColor('#ffffff'); tg.setBackgroundColor('#f8fafc'); tg.disableVerticalSwipes?.(); } catch {}
    ['safeAreaChanged', 'contentSafeAreaChanged', 'fullscreenChanged', 'viewportChanged'].forEach(ev => tg.onEvent?.(ev, applyTelegramSafeArea));
    tg.BackButton.onClick(() => {
      if (AppState.activeTaskDetailId) closeTaskDetailView();
      else if (document.body.dataset.page === 'profile' && AppState.activeWalletView) closeWalletView();
      else if (document.body.dataset.page === 'admin') window.location.href = 'profile.html';
      else if (document.body.dataset.page !== 'home') navigateToPage('index.html');
    });
    updateTelegramBackButton();
  }

  if (!tg || !tg.initData) return showTelegramOnlyScreen();
  if (typeof firebase.auth !== 'function') {
    hideAppLoader(true);
    return showToast('firebase-auth-compat.js missing in HTML!', true);
  }

  updateBalanceUI(); updateBotVerifyBannerUI();
  await bootCurrentPage(AppState.navToken);

  try {
    updateAppLoaderText(t('loader_status_auth'));
    const authPromise = authWithRetry(), fbUser = await waitForInitialAuthUser(1000);
    if (fbUser && AppState.user?.id && fbUser.uid === String(AppState.user.id)) {
      AppState.authReady = true; attachRealtimeListeners();
      updateAppLoaderText(t('loader_status_ready'));
      loadSettings(); bootCurrentPage(AppState.navToken);
      hideAppLoader();
      authPromise.then(async res => {
        applyAuthSessionData(res);
        if (firebase.auth().currentUser?.uid !== String(res.user.id)) await firebase.auth().signInWithCustomToken(res.customToken);
        attachRealtimeListeners();
      }).catch(err => console.warn('Background auth sync warning:', err));
    } else {
      const res = await authPromise; applyAuthSessionData(res);
      if (!fbUser || fbUser.uid !== String(AppState.user.id)) await firebase.auth().signInWithCustomToken(res.customToken);
      AppState.authReady = true; attachRealtimeListeners();
      updateAppLoaderText(t('loader_status_ready'));
      await loadSettings(); await bootCurrentPage(AppState.navToken);
      hideAppLoader();
    }
    prefetchMainPages();
  } catch (err) {
    hideAppLoader(true);
    console.error(err); showToast(err.message || 'App failed to load!', true);
    const fb = $('tasks-container') || $('recent-tasks-list');
    if (fb && !AppState.activeTasks.length) fb.innerHTML = `<div class="card empty-state"><div class="empty-msg">${t('net_error')}</div><button type="button" class="btn btn-sm btn-auto" onclick="location.reload()">${t('retry_btn')}</button></div>`;
  }
}

document.addEventListener('DOMContentLoaded', initApp);
