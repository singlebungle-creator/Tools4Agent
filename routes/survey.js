const express=require('express');
const router=express.Router();
const fs=require('fs');
const path=require('path');

const template=require('../lib/template.js');

const bodyParser=require('body-parser');

router.use(bodyParser.urlencoded({extended: false}));
router.get('*splat', (req,res,next) => {
	fs.readdir('./data/survey', (err, filelist) => {
		req.list=filelist;
		next();
	});
});

router.get('/', (req,res) => {
	var list=template.surveyList(req.list);
	var title='설문조사';
	var html=template.html(title,`<a href='/tools/survey/create'>설문 시작</a>
	`,list);
	res.send(html);
});

router.get('/create', (req,res) => {
	var title='설정';
	var html =template.html(title, '', `
	<form action='/tools/survey/create', method='POST'>
	<div>제목 : <input type='text' name='title' placeholder='title'></div>
	<div>문항 수 : <input type='text' name='numQuestion'><input type='submit'></div>
	</form>
	`);
	res.send(html);
});

router.post('/create', (req,res) => {
	var post=req.body;
	var title=post.title;
	var numQuestion=post.numQuestion;
	var content=''
	for (let i=0;i<numQuestion-1;i++) {
		content+='0.0.0.0.0.0.0.0/';
	}
	content+='0.0.0.0.0.0.0.0';
	fs.writeFile(`data/survey/${title}`, content, 'utf-8', (err) => {
		if (err) throw err;
		res.redirect(`/tools/survey/${title}`);
	});
});

router.get('/update/:pageId', (req,res,next) =>  {
	var filteredId=path.parse(req.params.pageId).base;
	fs.readFile(`data/survey/${filteredId}`,'utf-8', (err, content) => {
		var len=content.split('/').length;
		if (err) next(err); else {
			var html=template.html(filteredId, `<a href='/tools/survey/${filteredId}'>되돌아가기</a>
				<div><input type='text' id='ipt' onkeypress='update(event)'>
				<p id='test'></p>
				<script>
					update=(_event) => {
						var arr=['1','2','3','4','5','6','7','8'];
						var ipt=document.getElementById('ipt').value;
						if (_event.keyCode==13) {
							if (ipt.length!==${len}) {
								alert('길이 오류!');
							} else {
								for (let i=1;i<ipt.length+1;i++) {
									if (arr.includes(ipt[i-1])) {
									var id=i+','+ipt[i-1];
									document.getElementById(id).innerText++;
									} else {
										alert('범위 오류!');
										break;
									}
								};
							}
							document.getElementById('ipt').value='';
						}
					}
				</script>
							`, template.surveyTable(filteredId,content));
			res.send(html);
		}
	});
});

router.get('/delete/:pageId', (req,res,next) => {
	var fileName=path.parse(req.params.pageId).base;
	fs.unlink(`data/survey/${fileName}`, (err) => {
		if (err) throw err;
		res.redirect('/tools/survey');
	});
});

router.get('/:pageId', (req,res,next) => {
	var filteredId=path.parse(req.params.pageId).base;
	fs.readFile(`data/survey/${filteredId}`, 'utf-8', (err, content) => { 
		if (err) next(err); else {
			var html=template.html(filteredId, `<a href='/tools/survey'>되돌아가기</a>
			<a href='/tools/survey/update/${filteredId}'>수정</a>
			<a href='/tools/survey/delete/${filteredId}'>삭제</a>`, template.surveyTable(filteredId,content));
			res.send(html);
		}
	});
});
	

module.exports=router;
