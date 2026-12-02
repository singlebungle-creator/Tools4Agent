//libraries
const express=require('express');
//const fs=require('fs');
//const url=require('url');
const path=require('path');
//const qs=require('querystring');

//routes&module
const indexRouter=require('./routes/index');
const noticeRouter=require('./routes/notice');
const calendarRouter=require('./routes/calendar');
const toolsRouter=require('./routes/tools');

//third-party middlewares

const app=express();
const port=1236;


app.use('/lib', express.static(path.join(__dirname, 'lib')));
app.use('/data', express.static(path.join(__dirname, 'data')));

app.use('/',indexRouter);
app.use('/calendar', calendarRouter);
app.use('/notice',noticeRouter);
app.use('/tools',toolsRouter);
app.use('/slimevolley', express.static(path.join(__dirname, 'routes', 'slimevolley')));

app.listen(port, () => {
	console.log(`Example app listening on port ${port}`);
});
