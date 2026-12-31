/// <reference path="../pb_data/types.d.ts" />

onRecordCreateRequest((e) => {
  require(`${__hooks}/lib/own.js`).checkItem(e);
  e.next();
}, "purchase_items");
